import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Field } from '../../components/Field';
import { Avatar, BackButton, Button, Card, Chip } from '../../components/ui';
import { cadenceDays, daysSince, health, humanDays, nextBirthday } from '../../lib/cadence';
import { draftsFor, GIFT_STARTERS } from '../../lib/drafts';
import { daysUntil, EVENT_KINDS, eventEmoji, giftIdeas, parseEventDate, TRADITIONS } from '../../lib/moments';
import { dayOf, rhythm } from '../../lib/scan';
import { available, CHANNEL_META, messengerName, reachNote, reachOut } from '../../lib/reach';
import { logContact, removePerson, snooze, updatePerson, useStore } from '../../lib/store';
import { Channel, EventKind, LogEntry, Person, Ring, RINGS, Tradition } from '../../lib/types';
import { colors, radius, RING_COLORS, type } from '../../theme';

const LOG_LABEL: Record<LogEntry['channel'], string> = { text: '💬 Texted', whatsapp: '🟢 WhatsApp', messenger: '🔵 Messenger', signal: '🔒 Signal', email: '✉️ Emailed', call: '📞 Called', 'in-person': '🤝 Saw them', imported: '📥 Imported' };
const CADENCES = [7, 14, 30, 60, 90, 180];

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { people, loaded } = useStore();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const w = Math.min(width, 640);
  const p = people.find((x) => x.id === id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (!p)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: colors.bg }}>
        <Text style={type.h2}>This person isn't in your orbit anymore.</Text>
        <Button label="Back home" onPress={() => router.replace('/')} />
      </View>
    );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 48, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
      <View style={{ width: w, paddingHorizontal: 20, gap: 16 }}>
        <BackButton onPress={back} />
        <Header p={p} />
        <ReachOut p={p} />
        <Section title="How close">
          <RingAndCadence p={p} />
        </Section>
        <Section title="Big moments">
          <Moments p={p} />
        </Section>
        <ListEditor title="Things to remember" hint="Their new job, a trip, the dog's name. These shape your drafts." items={p.notes} placeholder="e.g. Started a new job" onChange={(notes) => updatePerson(p.id, { notes })} />
        <ListEditor title="Gift ideas" hint="Jot ideas the moment you hear them." items={p.gifts} placeholder="e.g. That ramen cookbook" onChange={(gifts) => updatePerson(p.id, { gifts })} starters={[...giftIdeas(p), ...GIFT_STARTERS]} shoppable={giftIdeas(p)} />
        <Section title="Details">
          <Details p={p} />
        </Section>
        <Section title="History">
          <History p={p} />
        </Section>
        <DeleteButton p={p} />
      </View>
    </ScrollView>
  );
}

function Header({ p }: { p: Person }) {
  const h = health(p);
  const b = nextBirthday(p);
  const status = { good: { t: 'In close orbit', c: colors.mint }, due: { t: 'Due for a hello', c: colors.amber }, drifting: { t: 'Drifting away', c: colors.coral } }[h];
  const last = p.log.length ? `Last talked ${humanDays(daysSince(p))}` : 'No catch-ups logged yet';
  const yearAgo = Date.now() - 365 * 86400000;
  const gap = rhythm(p.log.filter((l) => Date.parse(l.at) > yearAgo).map((l) => dayOf(l.at)));
  const usually = gap === undefined ? '' : gap <= 2 ? ' · Usually every day or two' : gap < 14 ? ` · Usually every ${Math.round(gap)} days` : gap < 45 ? ` · Usually every ${Math.round(gap / 7)} weeks` : ` · Usually every ${Math.round(gap / 30)} months`;
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <Avatar name={p.name} photo={p.photo} color={p.color} size={84} />
      <Text style={[type.h1, { textAlign: 'center' }]}>{p.name}</Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        <View style={[styles.pill, { backgroundColor: status.c + '22' }]}>
          <Text style={{ color: status.c, fontWeight: '800' }}>{status.t}</Text>
        </View>
        <View style={[styles.pill, { backgroundColor: RING_COLORS[p.ring] + '22' }]}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>{RINGS[p.ring].name}</Text>
        </View>
      </View>
      <Text style={type.dim}>
        {last}
        {usually}
        {b ? ` · 🎂 ${b.inDays === 0 ? 'Birthday today!' : `Birthday in ${b.inDays} ${b.inDays === 1 ? 'day' : 'days'}`}` : ''}
      </Text>
    </View>
  );
}

function ReachOut({ p }: { p: Person }) {
  const [seed, setSeed] = useState(0);
  const drafts = draftsFor(p, seed);
  const [i, setI] = useState(0);
  const [text, setText] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const msg = text ?? drafts[i % drafts.length] ?? '';
  const chans = available(p);
  const ordered: Channel[] = p.preferred && chans.includes(p.preferred) ? [p.preferred, ...chans.filter((c) => c !== p.preferred)] : chans;

  const mark = (c: LogEntry['channel'], label: string) => {
    logContact(p.id, c);
    setDone(label);
    setTimeout(() => setDone(null), 2500);
  };

  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={type.h2}>Say hi</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setText(null);
            if (i + 1 >= drafts.length) {
              setI(0);
              setSeed((s) => s + 1);
            } else setI(i + 1);
          }}
        >
          <Text style={{ color: colors.violet, fontWeight: '800' }}>↻ Another idea</Text>
        </Pressable>
      </View>
      <TextInput value={msg} onChangeText={setText} multiline accessibilityLabel="Message" style={styles.draft} />
      {ordered.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {ordered.map((c, k) => (
            <Button key={c} small kind={k === 0 ? 'primary' : 'secondary'} icon={CHANNEL_META[c].icon} label={CHANNEL_META[c].label} onPress={() => reachOut(p, c, msg).then((r) => setDone(reachNote(c, r)))} />
          ))}
        </View>
      ) : (
        <Text style={type.dim}>Add a phone number, email or Messenger name below and these become one-tap buttons. Until then, copy the message into any app.</Text>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button small kind="ghost" label="✓ We talked" onPress={() => mark(p.preferred ?? 'text', 'Logged. Nice work!')} />
        <Button small kind="ghost" label="🤝 We met up" onPress={() => mark('in-person', 'Logged. Nice work!')} />
        <Button small kind="ghost" label="💤 Snooze a week" onPress={() => { snooze(p.id, 7); setDone('Snoozed for a week.'); }} />
      </View>
      {!!done && <Text style={{ color: colors.mint, fontWeight: '800' }}>{done}</Text>}
    </Card>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card style={{ gap: 10 }}>
      <Text style={type.h2}>{title}</Text>
      {children}
    </Card>
  );
}

function RingAndCadence({ p }: { p: Person }) {
  const every = cadenceDays(p);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {RINGS.map((r, i) => (
          <Chip key={r.name} label={r.name} color={RING_COLORS[i]} selected={p.ring === i} onPress={() => updatePerson(p.id, { ring: i as Ring, everyDays: undefined, fromScan: false })} />
        ))}
      </View>
      <Text style={type.dim}>Remind me to reach out every…</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {CADENCES.map((d) => (
          <Chip key={d} label={d < 30 ? `${d / 7 === 1 ? '1 week' : `${d / 7} weeks`}` : d === 30 ? '1 month' : `${d / 30} months`} selected={every === d} onPress={() => updatePerson(p.id, { everyDays: d === RINGS[p.ring].days ? undefined : d, fromScan: false })} />
        ))}
      </View>
    </View>
  );
}

function Moments({ p }: { p: Person }) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [kind, setKind] = useState<EventKind>('other');
  const celebrates = p.celebrates ?? [];
  const parsed = parseEventDate(date);
  const events = [...(p.events ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const toggle = (t: Tradition) => updatePerson(p.id, { celebrates: celebrates.includes(t) ? celebrates.filter((x) => x !== t) : [...celebrates, t] });
  const save = () => {
    if (!parsed) return;
    const label = title.trim() || EVENT_KINDS.find((k) => k.id === kind)!.label;
    updatePerson(p.id, { events: [...(p.events ?? []), { id: `e-${Date.now()}`, title: label, date: parsed, kind }] });
    setTitle('');
    setDate('');
    setKind('other');
    setAdding(false);
  };
  return (
    <View style={{ gap: 10 }}>
      <Text style={type.label}>Holidays they celebrate</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TRADITIONS.map((t) => (
          <Chip key={t.id} label={`${t.emoji} ${t.label}`} selected={celebrates.includes(t.id)} onPress={() => toggle(t.id)} />
        ))}
      </View>
      <Text style={type.dim}>You'll get a nudge and a ready message when one comes up.</Text>

      <Text style={[type.label, { marginTop: 8 }]}>Life events</Text>
      {events.length === 0 && !adding && <Text style={type.dim}>A wedding, an exam, a trip, a new job. You'll be reminded to wish them luck and ask how it went.</Text>}
      {events.map((e) => {
        const d = daysUntil(e.date);
        const when = d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : d > 0 ? `In ${d} days` : `${-d} days ago`;
        return (
          <View key={e.id} style={styles.item}>
            <Text style={{ fontSize: 20 }}>{eventEmoji(e.kind)}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[type.body, { fontWeight: '700' }]}>{e.title}</Text>
              <Text style={type.dim}>
                {new Date(e.date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} · {when}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${e.title}`} hitSlop={10} onPress={() => updatePerson(p.id, { events: (p.events ?? []).filter((x) => x.id !== e.id), dismissed: [...(p.dismissed ?? []), `${e.kind}|${e.date}`] })}>
              <Text style={{ color: colors.inkFaint, fontSize: 18 }}>✕</Text>
            </Pressable>
          </View>
        );
      })}
      {adding ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {EVENT_KINDS.map((k) => (
              <Chip key={k.id} label={`${k.emoji} ${k.label}`} selected={kind === k.id} onPress={() => setKind(k.id)} />
            ))}
          </View>
          <TextInput value={title} onChangeText={setTitle} placeholder="What is it? e.g. Bar exam, Sam's wedding" placeholderTextColor={colors.inkFaint} accessibilityLabel="Event" style={styles.input} />
          <TextInput value={date} onChangeText={setDate} placeholder="When? MM/DD, like 06/14" placeholderTextColor={colors.inkFaint} keyboardType="numbers-and-punctuation" accessibilityLabel="Date" onSubmitEditing={save} style={styles.input} />
          {!!date && !parsed && <Text style={{ color: colors.coral }}>Use MM/DD, like 06/14 (add /2027 for another year).</Text>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button small label="Save" onPress={save} disabled={!parsed} />
            <Button small kind="ghost" label="Cancel" onPress={() => setAdding(false)} />
          </View>
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setAdding(true)}>
          <Text style={{ color: colors.violet, fontWeight: '800' }}>＋ Add a life event</Text>
        </Pressable>
      )}
    </View>
  );
}

const shopUrl = (q: string) => `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(q.split(/ or |, /)[0].replace(/^(a|an|some|nice)\s+/i, ''))}`;

function ShopLink({ q }: { q: string }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Shop for ${q}`} hitSlop={8} onPress={() => Linking.openURL(shopUrl(q))}>
      <Text style={{ color: colors.violet, fontWeight: '800', fontSize: 13 }}>Shop ↗</Text>
    </Pressable>
  );
}

function ListEditor({ title, hint, items, placeholder, onChange, starters, shoppable }: { title: string; hint: string; items: string[]; placeholder: string; onChange: (v: string[]) => void; starters?: string[]; shoppable?: string[] }) {
  const [v, setV] = useState('');
  const add = (s: string) => {
    const t = s.trim();
    if (!t) return;
    onChange([t, ...items.filter((x) => x !== t)]);
    setV('');
  };
  return (
    <Section title={title}>
      <Text style={type.dim}>{hint}</Text>
      {items.map((it) => (
        <View key={it} style={styles.item}>
          <Text style={[type.body, { flex: 1 }]}>{it}</Text>
          {shoppable && <ShopLink q={it} />}
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${it}`} hitSlop={10} onPress={() => onChange(items.filter((x) => x !== it))}>
            <Text style={{ color: colors.inkFaint, fontSize: 18 }}>✕</Text>
          </Pressable>
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <TextInput value={v} onChangeText={setV} placeholder={placeholder} placeholderTextColor={colors.inkFaint} onSubmitEditing={() => add(v)} returnKeyType="done" accessibilityLabel={`Add to ${title}`} style={[styles.input, { flex: 1, minWidth: 0 }]} />
        <Button small label="Add" onPress={() => add(v)} disabled={!v.trim()} />
      </View>
      {(() => {
        // Gift ideas from what you know stay visible; generic starters only while the list is empty.
        const ideas = (starters ?? []).filter((x) => !items.includes(x) && (items.length === 0 || shoppable?.includes(x))).slice(0, 5);
        if (!ideas.length) return null;
        return (
          <View style={{ gap: 8 }}>
            <Text style={type.label}>{shoppable?.some((x) => ideas.includes(x)) ? 'Ideas from what you know' : 'Stuck? Try one'}</Text>
            {ideas.map((x) => (
              <View key={x} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Pressable style={{ flex: 1 }} onPress={() => add(x)} accessibilityRole="button">
                  <Text style={{ color: colors.violet, fontWeight: '700' }}>＋ {x}</Text>
                </Pressable>
                {shoppable?.includes(x) && <ShopLink q={x} />}
              </View>
            ))}
          </View>
        );
      })()}
    </Section>
  );
}

function Details({ p }: { p: Person }) {
  const [name, setName] = useState(p.name);
  const [phone, setPhone] = useState(p.phone ?? '');
  const [email, setEmail] = useState(p.email ?? '');
  const [messenger, setMessenger] = useState(p.messenger ?? '');
  const [birthday, setBirthday] = useState(p.birthday ?? '');
  const [saved, setSaved] = useState(false);
  const bOk = !birthday || /^(\d{4}-)?\d{2}-\d{2}$/.test(birthday.trim());
  const dirty = name !== p.name || phone !== (p.phone ?? '') || email !== (p.email ?? '') || messenger !== (p.messenger ?? '') || birthday !== (p.birthday ?? '');
  const chans = available({ phone, email, messenger });
  return (
    <View>
      <Field label="Name" value={name} onChange={setName} />
      <Field label="Phone" value={phone} onChange={setPhone} keyboard="phone-pad" placeholder="+1 555 123 4567" />
      <Field label="Email" value={email} onChange={setEmail} keyboard="email-address" placeholder="name@example.com" />
      <Field label="Messenger username" value={messenger} onChange={setMessenger} keyboard="url" placeholder="e.g. jess.kim (from m.me/jess.kim)" />
      <Field label="Birthday (MM-DD, year optional)" value={birthday} onChange={setBirthday} keyboard="numbers-and-punctuation" placeholder="04-27 or 1990-04-27" />
      {!bOk && <Text style={{ color: colors.coral, marginTop: 6 }}>Use MM-DD, like 04-27.</Text>}
      {chans.length > 1 && (
        <>
          <Text style={[type.label, { marginTop: 14 }]}>Best way to reach them</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {chans.map((c) => (
              <Chip key={c} label={`${CHANNEL_META[c].icon} ${CHANNEL_META[c].label}`} selected={p.preferred === c} onPress={() => updatePerson(p.id, { preferred: c })} />
            ))}
          </View>
        </>
      )}
      <Button
        style={{ marginTop: 16 }}
        label={saved && !dirty ? 'Saved ✓' : 'Save details'}
        disabled={!dirty || !bOk || !name.trim()}
        onPress={() => {
          updatePerson(p.id, { name: name.trim(), phone: phone.trim() || undefined, email: email.trim() || undefined, messenger: messengerName(messenger) || undefined, birthday: birthday.trim() || undefined });
          setMessenger(messengerName(messenger));
          setSaved(true);
        }}
      />
    </View>
  );
}

function History({ p }: { p: Person }) {
  const [all, setAll] = useState(false);
  if (!p.log.length) return <Text style={type.dim}>Nothing yet. Tap "We talked" after any catch-up and it shows up here.</Text>;
  const list = all ? p.log : p.log.slice(0, 5);
  return (
    <View style={{ gap: 8 }}>
      {list.map((l, k) => (
        <View key={l.at + k} style={styles.item}>
          <Text style={[type.body, { flex: 1 }]}>{LOG_LABEL[l.channel]}</Text>
          <Text style={type.dim}>{new Date(l.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: new Date(l.at).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}</Text>
        </View>
      ))}
      {p.log.length > 5 && (
        <Pressable onPress={() => setAll(!all)}>
          <Text style={{ color: colors.violet, fontWeight: '800' }}>{all ? 'Show less' : `Show all ${p.log.length}`}</Text>
        </Pressable>
      )}
    </View>
  );
}

function DeleteButton({ p }: { p: Person }) {
  const [sure, setSure] = useState(false);
  return (
    <Button
      kind={sure ? 'danger' : 'ghost'}
      label={sure ? `Tap again to remove ${p.name.split(' ')[0]}` : 'Remove from my orbit'}
      onPress={() => {
        if (!sure) return setSure(true);
        removePerson(p.id);
        router.replace('/');
      }}
    />
  );
}

const styles = StyleSheet.create({
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  draft: { backgroundColor: colors.violetSoft, borderRadius: radius.md, padding: 14, fontSize: 16, lineHeight: 22, color: colors.ink, minHeight: 84, textAlignVertical: 'top' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  input: { backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 11, fontSize: 16, color: colors.ink },
});
