#!/bin/sh
# Orbit Mac scan.
#
# Reads, on your Mac only: Messages (texts and iMessages), the call history your
# iPhone shares with your Mac, WhatsApp for Mac if you use it, and Contacts for
# names and birthdays. Writes close-orbit-scan.json to your Desktop with, per
# person, the DAYS you texted / called / WhatsApp'd in the past year and how often.
#
# It also reads the last 4 months of one-on-one messages, here on the Mac, to pick
# out what people talk about (running, coffee, their dog...) and dates they mention
# (a wedding on 6/14, a bar exam on Feb 24). The file holds only those topic words
# and event dates: never message text. Nothing is uploaded anywhere.
# To skip that and keep dates and counts only:  ... | ORBIT_COUNTS_ONLY=1 sh
#
# Run in Terminal:  curl -fsSL https://close-orbit.vercel.app/orbit-scan.sh | sh

OUT="$HOME/Desktop/close-orbit-scan.json"
TMP=$(mktemp -d)
EV="$TMP/ev.db"
trap 'rm -rf "$TMP"' EXIT

say() { printf '%s\n' "$*"; }

if ! command -v sqlite3 >/dev/null 2>&1; then
  say "This needs a Mac (sqlite3 is built into macOS)."
  exit 1
fi

CHAT="$HOME/Library/Messages/chat.db"
CALLS="$HOME/Library/Application Support/CallHistoryDB/CallHistory.storedata"
WA="$HOME/Library/Group Containers/group.net.whatsapp.WhatsApp.shared/ChatStorage.sqlite"
AB="$HOME/Library/Application Support/AddressBook/Sources"

# Copy a database (plus its -wal/-shm journal) so we never touch the original.
grab() {
  [ -f "$1" ] || return 1
  cp "$1" "$TMP/$2" 2>/dev/null || return 2
  for j in wal shm; do [ -f "$1-$j" ] && cp "$1-$j" "$TMP/$2-$j" 2>/dev/null; done
  return 0
}

if [ -f "$CHAT" ] && ! grab "$CHAT" chat.db; then
  say ""
  say "macOS blocked access. One-time fix:"
  say "  System Settings > Privacy & Security > Full Disk Access > turn on Terminal."
  say "Then quit Terminal, open it again, and run the same command."
  command -v open >/dev/null 2>&1 && open "x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles"
  exit 1
fi

sqlite3 "$EV" "CREATE TABLE ev(handle TEXT, kind TEXT, at REAL); CREATE TABLE nm(handle TEXT, name TEXT, pri INT); CREATE TABLE bd(handle TEXT, bday TEXT); CREATE TABLE lr(key TEXT, j TEXT);"

found=""
if [ -f "$TMP/chat.db" ]; then
  sqlite3 "$EV" "ATTACH '$TMP/chat.db' AS s;
    INSERT INTO ev SELECT h.id, 'text', CASE WHEN m.date > 100000000000 THEN m.date / 1000000000.0 ELSE m.date END
    FROM s.message m JOIN s.handle h ON m.handle_id = h.ROWID WHERE m.date > 0;" 2>/dev/null && found="$found Messages,"
fi

if grab "$CALLS" calls.db; then
  sqlite3 "$EV" "ATTACH '$TMP/calls.db' AS s;
    INSERT INTO ev SELECT CAST(ZADDRESS AS TEXT), 'call', ZDATE FROM s.ZCALLRECORD WHERE ZADDRESS IS NOT NULL AND ZDATE > 0;" 2>/dev/null && found="$found calls,"
fi

if grab "$WA" wa.db; then
  sqlite3 "$EV" "ATTACH '$TMP/wa.db' AS s;
    INSERT INTO ev SELECT '+' || replace(c.ZCONTACTJID, '@s.whatsapp.net', ''), 'whatsapp', m.ZMESSAGEDATE
      FROM s.ZWAMESSAGE m JOIN s.ZWACHATSESSION c ON m.ZCHATSESSION = c.Z_PK
      WHERE c.ZCONTACTJID LIKE '%@s.whatsapp.net' AND m.ZMESSAGEDATE > 0;
    INSERT INTO nm SELECT '+' || replace(ZCONTACTJID, '@s.whatsapp.net', ''), ZPARTNERNAME, 2
      FROM s.ZWACHATSESSION WHERE ZCONTACTJID LIKE '%@s.whatsapp.net' AND ZPARTNERNAME <> '';" 2>/dev/null && found="$found WhatsApp,"
fi

if [ -d "$AB" ]; then
  n=0
  for db in "$AB"/*/AddressBook-v22.abcddb; do
    n=$((n + 1))
    grab "$db" "ab$n.db" || continue
    sqlite3 "$EV" "ATTACH '$TMP/ab$n.db' AS s;
      INSERT INTO nm SELECT x.ZFULLNUMBER, TRIM(COALESCE(r.ZFIRSTNAME,'') || ' ' || COALESCE(r.ZLASTNAME,'')), 1 FROM s.ZABCDPHONENUMBER x JOIN s.ZABCDRECORD r ON x.ZOWNER = r.Z_PK;
      INSERT INTO nm SELECT x.ZADDRESS, TRIM(COALESCE(r.ZFIRSTNAME,'') || ' ' || COALESCE(r.ZLASTNAME,'')), 1 FROM s.ZABCDEMAILADDRESS x JOIN s.ZABCDRECORD r ON x.ZOWNER = r.Z_PK;" 2>/dev/null && found="$found Contacts,"
    # Birthdays (Contacts stores them as seconds since 2001; year 1604 means no year given).
    sqlite3 "$EV" "ATTACH '$TMP/ab$n.db' AS s;
      INSERT INTO bd SELECT x.ZFULLNUMBER, strftime('%Y-%m-%d', r.ZBIRTHDAY + 978307200 + 43200, 'unixepoch') FROM s.ZABCDPHONENUMBER x JOIN s.ZABCDRECORD r ON x.ZOWNER = r.Z_PK WHERE r.ZBIRTHDAY IS NOT NULL;
      INSERT INTO bd SELECT x.ZADDRESS, strftime('%Y-%m-%d', r.ZBIRTHDAY + 978307200 + 43200, 'unixepoch') FROM s.ZABCDEMAILADDRESS x JOIN s.ZABCDRECORD r ON x.ZOWNER = r.Z_PK WHERE r.ZBIRTHDAY IS NOT NULL;" 2>/dev/null
  done
fi

if [ -z "$found" ]; then
  say "Couldn't find Messages, calls or WhatsApp on this Mac."
  exit 1
fi

# What people talk about, learned here on the Mac from recent one-on-one messages.
learned=""
if [ -z "$ORBIT_COUNTS_ONLY" ] && command -v perl >/dev/null 2>&1; then
  cat > "$TMP/learn.pl" <<'PERL'
# Orbit: turns recent 1:1 messages into short topics and dated life events, on this Mac.
# Input (stdin, tab separated): handle, is_from_me, apple_date, hex(text), hex(attributedBody)
# Output: SQL inserts of (key, json) with topic labels and event kinds/dates only. No message text.
use strict; use warnings; use utf8;
use Time::Local;
binmode STDOUT, ':utf8';

my %TOPICS = (
  'running' => qr/\b(running|marathon|half marathon|5k|10k|ultra|strava|long run)\b/,
  'cycling' => qr/\b(cycling|bike ride|peloton|biking)\b/,
  'climbing' => qr/\b(climbing|bouldering|climbing gym)\b/,
  'yoga' => qr/\b(yoga|pilates)\b/,
  'the gym' => qr/\b(gym|lifting|crossfit|workout)\b/,
  'hiking' => qr/\b(hike|hiking|trail)\b/,
  'skiing' => qr/\b(ski|skiing|snowboard\w*)\b/,
  'tennis' => qr/\b(tennis|pickleball|padel)\b/,
  'golf' => qr/\b(golf)\b/,
  'basketball' => qr/\b(basketball|knicks|nba)\b/,
  'football' => qr/\b(nfl|giants|jets|fantasy football|super bowl)\b/,
  'soccer' => qr/\b(soccer|premier league|world cup)\b/,
  'baseball' => qr/\b(baseball|yankees|mets)\b/,
  'cooking' => qr/\b(cook|cooking|recipe|dinner party|made dinner)\b/,
  'baking' => qr/\b(bake|baking|sourdough|cookies)\b/,
  'coffee' => qr/\b(coffee|espresso|latte)\b/,
  'wine' => qr/\b(wine|vino)\b/,
  'cocktails' => qr/\b(cocktail|cocktails|whiskey|whisky|bourbon)\b/,
  'books' => qr/\b(book|books|reading|novel|kindle)\b/,
  'music' => qr/\b(concert|album|guitar|piano|band|spotify|festival)\b/,
  'movies and shows' => qr/\b(movie|movies|netflix|hbo|series|episode)\b/,
  'gaming' => qr/\b(gaming|playstation|xbox|nintendo|video game)\b/,
  'board games' => qr/\b(board game|board games|catan)\b/,
  'chess' => qr/\b(chess|lichess)\b/,
  'travel' => qr/\b(trip|travel|flight|vacation|airbnb|passport)\b/,
  'their dog' => qr/\b(dog|puppy|pup)\b/,
  'their cat' => qr/\b(cat|kitten)\b/,
  'plants and gardening' => qr/\b(plant|plants|garden|gardening)\b/,
  'photography' => qr/\b(photo shoot|camera|photography|film camera)\b/,
  'art' => qr/\b(painting|drawing|museum|gallery|pottery|ceramics)\b/,
  'fashion' => qr/\b(sneakers|outfit|fashion|thrift)\b/,
  'tech' => qr/\b(coding|startup|chatgpt|claude|programming)\b/,
);
my %EVENTS = (
  wedding => [qr/\b(wedding|rehearsal dinner|bachelorette|bachelor party)\b/, 'Wedding'],
  exam => [qr/\b(bar exam|exam|mcat|lsat|gmat|gre|boards|finals|interview|interviewing)\b/, 'Exam or interview'],
  job => [qr/\b(new job|first day|start(ing)? (at|my new)|got the job|promotion|promoted)\b/, 'New job'],
  trip => [qr/\b(?i:flight|flying|trip|vacation)\b|\b(?:heading|going) to [A-Z]/, 'Trip'],
  baby => [qr/\b(due date|baby shower|due in|being induced)\b/, 'Baby'],
  move => [qr/\b(moving|move in|moving day|closing on)\b/, 'Moving'],
  grad => [qr/\b(graduation|graduating|commencement)\b/, 'Graduation'],
  other => [qr/\b(surgery|marathon|race day|recital|performance|opening night|launch)\b/, ''],
);
my %MON = (jan=>1,feb=>2,mar=>3,apr=>4,may=>5,jun=>6,jul=>7,aug=>8,sep=>9,sept=>9,oct=>10,nov=>11,dec=>12);
my @WD = qw(sunday monday tuesday wednesday thursday friday saturday);

sub decode_body {
  my ($hex) = @_; return '' unless $hex;
  my $b = pack('H*', $hex);
  my $i = index($b, 'NSString'); return '' if $i < 0;
  my $j = index($b, '+', $i + 8); return '' if $j < 0 || $j > $i + 24;
  my $len = ord(substr($b, $j + 1, 1)); my $start = $j + 2;
  if ($len == 0x81) { $len = unpack('v', substr($b, $j + 2, 2)); $start = $j + 4; }
  elsif ($len == 0x82) { $len = unpack('V', substr($b, $j + 2, 4)); $start = $j + 6; }
  my $t = substr($b, $start, $len);
  utf8::decode($t); return $t;
}
sub keyof { my $h = lc shift; return $h if index($h, '@') >= 0; (my $d = $h) =~ s/\D//g; return substr($d, -10); }
sub ymd { my @t = localtime(shift); sprintf('%04d-%02d-%02d', $t[5] + 1900, $t[4] + 1, $t[3]); }

# A date said in the message, relative to when it was sent.
sub when_in {
  my ($t, $sent) = @_;
  my @s = localtime($sent); my ($sy, $sm, $sd) = ($s[5] + 1900, $s[4] + 1, $s[3]);
  my $base = timelocal(0, 0, 12, $sd, $sm - 1, $sy);
  my $mk = sub { my ($m, $d) = @_; return undef if $m < 1 || $m > 12 || $d < 1 || $d > 31;
    my $y = $sy; my $x = eval { timelocal(0, 0, 12, $d, $m - 1, $y) }; return undef unless $x;
    $x = eval { timelocal(0, 0, 12, $d, $m - 1, $y + 1) } if $x < $base - 2 * 86400; $x };
  return $mk->($MON{lc $1}, $2) if $t =~ /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(st|nd|rd|th)?\b/i;
  return $mk->($1, $2) if $t =~ m{\b(\d{1,2})/(\d{1,2})\b(?!/\d)};
  return $base + 86400 if $t =~ /\btomorrow\b/i;
  return $base if $t =~ /\b(today|tonight|this morning)\b/i;
  if ($t =~ /\b(this|next|on)?\s*(sun|mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?)(day)?\b/i && defined $1) {
    my $w = lc $2; my ($idx) = grep { $WD[$_] =~ /^\Q$w\E/ } 0..6; return undef unless defined $idx;
    my $ahead = ($idx - $s[6] + 7) % 7; $ahead ||= 7;
    return $base + $ahead * 86400;
  }
  return undef;
}

my (%topic, %events);
my $now = time;
while (my $line = <STDIN>) {
  chomp $line;
  my ($handle, $me, $date, $hext, $hexb) = split /\t/, $line, -1;
  next unless $handle;
  my $text = $hext ? pack('H*', $hext) : ''; utf8::decode($text);
  $text = decode_body($hexb) if $text eq '' || $text eq "\x{fffc}";
  next unless length $text > 3;
  my $sent = $date > 100000000000 ? $date / 1e9 : $date; $sent += 978307200;
  my $k = keyof($handle); next unless length $k >= 7 || index($k, '@') >= 0;
  my $lc = lc $text;
  while (my ($name, $re) = each %TOPICS) { $topic{$k}{$name} += ($me ? 1 : 2) if $lc =~ $re; }
  next if $me; # life events: only what they say about themselves
  for my $kind (keys %EVENTS) {
    my ($re, $title) = @{$EVENTS{$kind}};
    next unless $text =~ $re;
    my $at = when_in($text, $sent); next unless $at;
    next if $at < $now - 7 * 86400 || $at > $now + 365 * 86400;
    if ($kind eq 'trip' && $text =~ /\b(?:to|in) ((?:[A-Z][a-z]+)(?: [A-Z][a-z]+)?)/) { $title = "Trip to $1"; }
    if ($kind eq 'other') { ($title) = $lc =~ $re; $title = ucfirst $title; }
    if ($kind eq 'exam') { my ($w) = $lc =~ $re; $title = $w =~ /^(mcat|lsat|gmat|gre)$/ ? uc($w) : $w =~ /^interview/ ? 'Interview' : ucfirst $w; }
    $events{$k}{"$kind|" . ymd($at)} = { kind => $kind, title => $title, date => ymd($at) };
  }
}

sub js { my $s = shift; $s =~ s/[^A-Za-z0-9 &'.-]//g; $s =~ s/'/''/g; return "\"$s\""; }
for my $k (keys %{{ %topic, %events }}) {
  my $t = $topic{$k} || {};
  my @top = grep { $t->{$_} >= 4 } sort { $t->{$b} <=> $t->{$a} } keys %$t;
  @top = @top[0 .. 4] if @top > 5;
  my @ev = sort { $a->{date} cmp $b->{date} } values %{ $events{$k} || {} };
  @ev = @ev[0 .. 3] if @ev > 4;
  next unless @top || @ev;
  my $json = '{"topics":[' . join(',', map { js($_) } @top) . '],"events":[' .
    join(',', map { '{"kind":' . js($_->{kind}) . ',"title":' . js($_->{title}) . ',"date":' . js($_->{date}) . '}' } @ev) . ']}';
  (my $kk = $k) =~ s/'/''/g;
  print "INSERT INTO lr VALUES('$kk','$json');\n";
}
PERL
  TAB=$(printf '\t')
  {
    [ -f "$TMP/chat.db" ] && sqlite3 -separator "$TAB" "$TMP/chat.db" "
      SELECT h.id, m.is_from_me, m.date, hex(m.text), hex(m.attributedBody)
      FROM message m JOIN handle h ON m.handle_id = h.ROWID
      JOIN chat_message_join cmj ON cmj.message_id = m.ROWID JOIN chat c ON c.ROWID = cmj.chat_id
      WHERE c.style = 45 AND m.date > (strftime('%s','now') - 978307200 - 120 * 86400) * 1000000000;" 2>/dev/null
    [ -f "$TMP/wa.db" ] && sqlite3 -separator "$TAB" "$TMP/wa.db" "
      SELECT '+' || replace(c.ZCONTACTJID, '@s.whatsapp.net', ''), m.ZISFROMME, m.ZMESSAGEDATE, hex(m.ZTEXT), ''
      FROM ZWAMESSAGE m JOIN ZWACHATSESSION c ON m.ZCHATSESSION = c.Z_PK
      WHERE c.ZCONTACTJID LIKE '%@s.whatsapp.net' AND m.ZTEXT IS NOT NULL
        AND m.ZMESSAGEDATE > strftime('%s','now') - 978307200 - 120 * 86400;" 2>/dev/null
  } | perl "$TMP/learn.pl" 2>/dev/null | sqlite3 "$EV" 2>/dev/null
  learned=$(sqlite3 "$EV" "SELECT COUNT(*) FROM lr;")
fi

# One row per person. Phone numbers match on their last 10 digits.
sqlite3 -batch -noheader "$EV" "
CREATE TEMP VIEW k AS SELECT handle, kind, at,
  CASE WHEN instr(handle, '@') > 0 THEN lower(trim(handle))
       ELSE substr(replace(replace(replace(replace(replace(replace(handle,' ',''),'-',''),'(',''),')',''),'+',''),'.',''), -10) END AS key
  FROM ev;
CREATE TEMP VIEW n AS SELECT
  CASE WHEN instr(handle, '@') > 0 THEN lower(trim(handle))
       ELSE substr(replace(replace(replace(replace(replace(replace(replace(handle,' ',''),'-',''),'(',''),')',''),'+',''),'.',''),char(160),''), -10) END AS key,
  name, pri FROM nm WHERE name <> '';
CREATE TEMP VIEW b AS SELECT
  CASE WHEN instr(handle, '@') > 0 THEN lower(trim(handle))
       ELSE substr(replace(replace(replace(replace(replace(replace(replace(handle,' ',''),'-',''),'(',''),')',''),'+',''),'.',''),char(160),''), -10) END AS key,
  MAX(CASE WHEN bday LIKE '1604-%' THEN substr(bday, 6) ELSE bday END) AS bday FROM bd GROUP BY 1;
CREATE TEMP VIEW d AS SELECT key, json_group_array(json_array(day, kind)) AS days FROM (
  SELECT DISTINCT key, date(at + 978307200, 'unixepoch', 'localtime') AS day, kind FROM k
  WHERE at > strftime('%s','now') - 978307200 - 365 * 86400 ORDER BY day DESC) GROUP BY key;
CREATE TEMP VIEW nbest AS SELECT key, name FROM (SELECT key, name, ROW_NUMBER() OVER (PARTITION BY key ORDER BY pri, length(name) DESC) AS r FROM n) WHERE r = 1;
CREATE TEMP VIEW p AS SELECT k.key, COALESCE(MAX(CASE WHEN k.handle LIKE '+%' THEN k.handle END), MAX(k.handle)) AS handle, n.name,
  MAX(at) AS last,
  MAX(CASE WHEN kind = 'text' THEN at END) AS lt,
  MAX(CASE WHEN kind = 'call' THEN at END) AS lc,
  MAX(CASE WHEN kind = 'whatsapp' THEN at END) AS lw,
  SUM(at > strftime('%s','now') - 978307200 - 90 * 86400) AS c90,
  SUM(kind = 'call' AND at > strftime('%s','now') - 978307200 - 90 * 86400) AS calls90,
  SUM(at <= strftime('%s','now') - 978307200 - 90 * 86400 AND at > strftime('%s','now') - 978307200 - 365 * 86400) AS before
  FROM k LEFT JOIN nbest n ON n.key = k.key
  WHERE length(k.key) >= 7 OR instr(k.key, '@') > 0
  GROUP BY k.key;
CREATE TEMP VIEW scored AS SELECT p.*, (c90 - calls90) + 5 * calls90 AS score, b.bday, d.days, lr.j AS learned FROM p
  LEFT JOIN b ON b.key = p.key LEFT JOIN d ON d.key = p.key LEFT JOIN (SELECT key, MAX(j) AS j FROM lr GROUP BY key) lr ON lr.key = p.key
  WHERE p.name IS NOT NULL OR p.c90 > 0;
SELECT json_object(
  'app', 'close-orbit-scan', 'version', 4,
  'createdAt', strftime('%Y-%m-%dT%H:%M:%SZ', 'now'),
  'contacts', (SELECT json_group_array(json_object(
     'handle', handle, 'name', name,
     'last', strftime('%Y-%m-%dT%H:%M:%SZ', last + 978307200, 'unixepoch'),
     'lastText', strftime('%Y-%m-%dT%H:%M:%SZ', lt + 978307200, 'unixepoch'),
     'lastCall', strftime('%Y-%m-%dT%H:%M:%SZ', lc + 978307200, 'unixepoch'),
     'lastWhatsApp', strftime('%Y-%m-%dT%H:%M:%SZ', lw + 978307200, 'unixepoch'),
     'count90', c90, 'calls90', calls90, 'before', before,
     'birthday', bday, 'days', json(COALESCE(days, '[]')), 'learned', json(learned),
     'ring', CASE WHEN score >= 60 THEN 0 WHEN score >= 10 THEN 1 WHEN score > 0 THEN 2 END))
     FROM (SELECT * FROM scored ORDER BY score DESC)));
" > "$OUT" || { say "Something went wrong while building the file."; exit 1; }

count=$(sqlite3 "$EV" "SELECT COUNT(DISTINCT handle) FROM ev;")
say ""
say "Done. Read${found%,} ($count numbers and addresses)."
say "Saved: $OUT"
if [ "${learned:-0}" -gt 0 ] 2>/dev/null; then
  say "Learned topics and upcoming dates for $learned people. No message text is in the file."
else
  say "Only dates and counts are in it. No message text."
fi
say ""
say "Next: AirDrop that file to your phone, then in Orbit tap"
say "Settings > Import a file and pick it."
command -v open >/dev/null 2>&1 && open -R "$OUT"
exit 0
