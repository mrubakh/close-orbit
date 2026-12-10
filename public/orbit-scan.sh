#!/bin/sh
# Close Orbit Mac scan.
#
# Reads, on your Mac only: Messages (texts and iMessages), the call history your
# iPhone shares with your Mac, WhatsApp for Mac if you use it, and Contacts for
# names and birthdays. Writes close-orbit-scan.json to your Desktop with, per
# person, only the DAYS you texted / called / WhatsApp'd in the past year and
# how often. Never message text, never call audio. Nothing is uploaded anywhere.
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

sqlite3 "$EV" "CREATE TABLE ev(handle TEXT, kind TEXT, at REAL); CREATE TABLE nm(handle TEXT, name TEXT, pri INT); CREATE TABLE bd(handle TEXT, bday TEXT);"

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
CREATE TEMP VIEW scored AS SELECT p.*, (c90 - calls90) + 5 * calls90 AS score, b.bday, d.days FROM p
  LEFT JOIN b ON b.key = p.key LEFT JOIN d ON d.key = p.key
  WHERE p.name IS NOT NULL OR p.c90 > 0;
SELECT json_object(
  'app', 'close-orbit-scan', 'version', 3,
  'createdAt', strftime('%Y-%m-%dT%H:%M:%SZ', 'now'),
  'contacts', (SELECT json_group_array(json_object(
     'handle', handle, 'name', name,
     'last', strftime('%Y-%m-%dT%H:%M:%SZ', last + 978307200, 'unixepoch'),
     'lastText', strftime('%Y-%m-%dT%H:%M:%SZ', lt + 978307200, 'unixepoch'),
     'lastCall', strftime('%Y-%m-%dT%H:%M:%SZ', lc + 978307200, 'unixepoch'),
     'lastWhatsApp', strftime('%Y-%m-%dT%H:%M:%SZ', lw + 978307200, 'unixepoch'),
     'count90', c90, 'calls90', calls90, 'before', before,
     'birthday', bday, 'days', json(COALESCE(days, '[]')),
     'ring', CASE WHEN score >= 60 THEN 0 WHEN score >= 10 THEN 1 WHEN score > 0 THEN 2 END))
     FROM (SELECT * FROM scored ORDER BY score DESC)));
" > "$OUT" || { say "Something went wrong while building the file."; exit 1; }

count=$(sqlite3 "$EV" "SELECT COUNT(DISTINCT handle) FROM ev;")
say ""
say "Done. Read${found%,} ($count numbers and addresses)."
say "Saved: $OUT"
say "Only dates and counts are in it. No message text."
say ""
say "Next: AirDrop that file to your phone, then in Close Orbit tap"
say "Settings > Import a file and pick it."
command -v open >/dev/null 2>&1 && open -R "$OUT"
exit 0
