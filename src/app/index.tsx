import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Orbit } from '../components/Orbit';
import { Avatar, Button, Card } from '../components/ui';
import { daysSince, dueList, health, humanDays } from '../lib/cadence';
import { draftsFor } from '../lib/drafts';
import { Moment, upcoming } from '../lib/moments';
import { scheduleDailyNudge } from '../lib/nudges';
import { bestChannel, CHANNEL_META, reachNote, reachOut } from '../lib/reach';
import { logContact, snooze, useStore } from '../lib/store';
import { Person, RINGS } from '../lib/types';
import { colors, radius, RING_COLORS, shadow, type } from '../theme';

let refreshed = false;

export default function Home() {
  const { people, settings, loaded } = useStore();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const w = Math.min(width, 640);
  // Keep reminders fresh (new birthdays, holidays, events) each time the app opens.
  useEffect(() => {
    if (loaded && settings.nudgesOn && !refreshed) {
      refreshed = true;
      scheduleDailyNudge(settings.nudgeHour);
    }
  }, [loaded, settings.nudgesOn, settings.nudgeHour]);
  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (!settings.onboarded || people.length === 0) return <Redirect href="/welcome" />;

  const due = dueList(people);
  const drifting = people.filter((p) => health(p) === 'drifting').length;
  const moments = upcoming(people);
  const orbitSize = Math.min(w - 40, 420);
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: insets.bottom + 40, alignItems: 'center' }}>
      <View style={{ width: w, paddingHorizontal: 20 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={type.label}>
              {hello}
              {settings.myName ? `, ${settings.myName}` : ''}
            </Text>
            <Text style={[type.hero, { fontSize: 30 }]}>Close Orbit</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} style={styles.iconBtn}>
            <Text style={{ fontSize: 18 }}>⚙︎</Text>
          </Pressable>
        </View>

        <LinearGradient colors={[colors.space2, colors.space]} style={styles.orbitCard}>
          <Text style={{ color: '#fff', fontSize: 17, fontWeight: '800' }}>
            {drifting === 0 ? 'Everyone is in close orbit ✨' : `${drifting} ${drifting === 1 ? 'person is' : 'people are'} drifting away`}
          </Text>
          <Text style={{ color: '#B9B4E8', marginTop: 4, fontSize: 14 }}>Tap anyone to catch up. People you haven't reached drift outward.</Text>
          <View style={{ alignItems: 'center', marginTop: 8 }}>
            <Orbit people={people} size={orbitSize - 32} onPress={(id) => router.push({ pathname: '/person/[id]', params: { id } })} />
          </View>
          <View style={styles.legend}>
            {RINGS.map((r, i) => (
              <View key={r.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: RING_COLORS[i] }} />
                <Text style={{ color: '#D6D2F5', fontSize: 12, fontWeight: '700' }}>{r.short}</Text>
              </View>
            ))}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.coral }} />
              <Text style={{ color: '#D6D2F5', fontSize: 12, fontWeight: '700' }}>Drifting</Text>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.sectionHead}>
          <Text style={type.h1}>Reach out today</Text>
          {due.length > 0 && <Text style={[type.dim, { fontWeight: '800' }]}>{due.length}</Text>}
        </View>
        {due.length === 0 ? (
          <Card>
            <Text style={type.h2}>You're all caught up 🎉</Text>
            <Text style={[type.dim, { marginTop: 4 }]}>Nobody is due right now. Surprise someone anyway?</Text>
          </Card>
        ) : (
          due.slice(0, 6).map((p) => <DueCard key={p.id} p={p} />)
        )}
        {due.length > 6 && <Text style={[type.dim, { textAlign: 'center', marginTop: 4 }]}>+{due.length - 6} more in your orbit</Text>}

        {moments.length > 0 && <ComingUp moments={moments} />}

        <View style={[styles.sectionHead, { marginTop: 28 }]}>
          <Text style={[type.h1, { fontSize: 22 }]}>Everyone</Text>
          <Button small label="＋ Add" onPress={() => router.push('/add')} />
        </View>
        {RINGS.map((r, i) => {
          const list = people.filter((p) => p.ring === i);
          if (!list.length) return null;
          return (
            <View key={r.name} style={{ marginBottom: 16 }}>
              <Text style={[type.label, { color: RING_COLORS[i], marginBottom: 6 }]}>
                {r.name} · {r.help.toLowerCase()}
              </Text>
              {list.map((p) => {
                const h = health(p);
                return (
                  <Pressable key={p.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/person/[id]', params: { id: p.id } })} style={styles.row}>
                    <Avatar name={p.name} photo={p.photo} color={p.color} size={38} />
                    <Text style={[type.body, { flex: 1, fontWeight: '700' }]} numberOfLines={1}>
                      {p.name}
                    </Text>
                    <Text style={{ color: h === 'drifting' ? colors.coral : h === 'due' ? '#C9860F' : colors.mint, fontWeight: '700', fontSize: 13 }}>{humanDays(daysSince(p))}</Text>
                  </Pressable>
                );
              })}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

function ComingUp({ moments }: { moments: Moment[] }) {
  const [all, setAll] = useState(false);
  const list = all ? moments : moments.slice(0, 5);
  const open = (id: string) => router.push({ pathname: '/person/[id]', params: { id } });
  return (
    <>
      <Text style={[type.h1, { fontSize: 22, marginTop: 28, marginBottom: 10 }]}>Coming up</Text>
      {list.map((m) => (
        <Pressable key={m.key} accessibilityRole="button" onPress={() => open(m.people[0].id)} style={[styles.row, { backgroundColor: colors.card }]}>
          <Text style={{ fontSize: 26 }}>{m.emoji}</Text>
          <View style={{ flex: 1 }}>
            <Text style={[type.body, { fontWeight: '800' }]} numberOfLines={1}>
              {m.title}
            </Text>
            <Text style={type.dim}>
              {m.when}
              {m.hint && m.kind !== 'holiday' ? ` · ${m.hint}` : ''}
            </Text>
            {m.kind === 'holiday' && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {m.people.map((p) => (
                  <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Wish ${p.name}`} onPress={() => open(p.id)} style={styles.wish}>
                    <Text style={{ color: colors.violet, fontWeight: '800', fontSize: 13 }}>{p.name.split(' ')[0]}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        </Pressable>
      ))}
      {moments.length > 5 && (
        <Pressable onPress={() => setAll(!all)} accessibilityRole="button">
          <Text style={{ color: colors.violet, fontWeight: '800', textAlign: 'center', marginTop: 4 }}>{all ? 'Show less' : `Show all ${moments.length}`}</Text>
        </Pressable>
      )}
    </>
  );
}

function DueCard({ p }: { p: Person }) {
  const [seed, setSeed] = useState(0);
  const [done, setDone] = useState(false);
  const [note, setNote] = useState<string>();
  // Each person starts from a different template so the list doesn't repeat itself.
  const base = [...p.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % 7;
  const drafts = draftsFor(p, base + seed);
  const draft = drafts[seed % drafts.length];
  const ch = bestChannel(p);
  const h = health(p);
  if (done) {
    return (
      <Card style={{ marginBottom: 12, alignItems: 'center' }}>
        <Text style={[type.h2, { color: colors.mint }]}>✓ {p.name.split(' ')[0]} is back in close orbit</Text>
        {!!note && <Text style={[type.dim, { marginTop: 4, textAlign: 'center' }]}>{note}</Text>}
      </Card>
    );
  }
  return (
    <Card style={{ marginBottom: 12 }}>
      <Pressable onPress={() => router.push({ pathname: '/person/[id]', params: { id: p.id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={p.name} photo={p.photo} color={p.color} />
        <View style={{ flex: 1 }}>
          <Text style={type.h2}>{p.name}</Text>
          <Text style={[type.dim, { fontSize: 14, color: h === 'drifting' ? colors.coral : colors.inkDim }]}>
            Last talked {humanDays(daysSince(p))} · {RINGS[p.ring].short}
          </Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Show another message idea" onPress={() => setSeed((s) => s + 1)} style={styles.draft}>
        <Text style={[type.body, { fontSize: 15 }]}>“{draft}”</Text>
        <Text style={{ color: colors.violet, fontWeight: '800', fontSize: 12, marginTop: 6 }}>↻ Another idea</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        {ch ? (
          <Button
            small
            icon={CHANNEL_META[ch].icon}
            label={CHANNEL_META[ch].label}
            style={{ flex: 1.4, paddingHorizontal: 10 }}
            onPress={async () => {
              const r = await reachOut(p, ch, draft);
              setNote(r.ok && !r.copied ? undefined : reachNote(ch, r));
              if (r.ok) setDone(true);
            }}
          />
        ) : null}
        <Button
          small
          kind="secondary"
          label="We talked"
          style={{ flex: 1, paddingHorizontal: 10 }}
          onPress={() => {
            logContact(p.id, ch ?? 'text');
            setDone(true);
          }}
        />
        <Button small kind="ghost" label="Not now" style={{ flex: 0.9, paddingHorizontal: 8 }} onPress={() => snooze(p.id, 3)} />
      </View>
      {!!note && <Text style={[type.dim, { marginTop: 8 }]}>{note}</Text>}
    </Card>
  );
}

const styles = StyleSheet.create({
  wish: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.violetSoft },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', ...shadow },
  orbitCard: { marginTop: 18, borderRadius: radius.lg, padding: 16, overflow: 'hidden' },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: 14, marginTop: 6, flexWrap: 'wrap' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 26, marginBottom: 12 },
  draft: { marginTop: 12, backgroundColor: colors.violetSoft, borderRadius: radius.md, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 10, borderRadius: radius.md, marginBottom: 6 },
});
