import * as Contacts from 'expo-contacts/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Field } from '../components/Field';
import { Avatar, BackButton, Button, Card, Chip } from '../components/ui';
import { CHANNEL_META, CHANNELS, messengerName } from '../lib/reach';
import { addPerson, useStore } from '../lib/store';
import { Channel, Ring, RINGS } from '../lib/types';
import { colors, radius, RING_COLORS, type } from '../theme';

type C = { id: string; name: string; phone?: string; email?: string; birthday?: string; photo?: string };

export default function Add() {
  const params = useLocalSearchParams<{ from?: string }>();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'manual' | 'contacts'>(params.from === 'contacts' && Platform.OS !== 'web' ? 'contacts' : 'manual');
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
      <View style={{ width: '100%', maxWidth: 640, paddingHorizontal: 20 }}>
        <BackButton onPress={back} />
        <Text style={[type.h1, { marginTop: 14 }]} accessibilityRole="header">
          Add to your orbit
        </Text>
        {Platform.OS !== 'web' && (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
            <Chip label="From contacts" selected={mode === 'contacts'} onPress={() => setMode('contacts')} />
            <Chip label="By name" selected={mode === 'manual'} onPress={() => setMode('manual')} />
          </View>
        )}
        {mode === 'manual' ? <Manual onDone={() => router.replace('/')} /> : <FromContacts onDone={() => router.replace('/')} />}
      </View>
    </ScrollView>
  );
}

function RingPicker({ ring, onChange }: { ring: Ring; onChange: (r: Ring) => void }) {
  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      {RINGS.map((r, i) => (
        <Pressable
          key={r.name}
          accessibilityRole="radio"
          accessibilityState={{ selected: ring === i }}
          onPress={() => onChange(i as Ring)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md, borderWidth: 2, borderColor: ring === i ? RING_COLORS[i] : colors.line, backgroundColor: ring === i ? RING_COLORS[i] + '18' : colors.card }}
        >
          <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: RING_COLORS[i] }} />
          <View>
            <Text style={[type.body, { fontWeight: '800' }]}>{r.name}</Text>
            <Text style={[type.dim, { fontSize: 13 }]}>Reach out {r.help.toLowerCase()}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

function Manual({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  const [ring, setRing] = useState<Ring>(1);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [messenger, setMessenger] = useState('');
  const [bday, setBday] = useState('');
  const [note, setNote] = useState('');
  const [preferred, setPreferred] = useState<Channel>('text');
  const [added, setAdded] = useState<string[]>([]);

  const birthday = useMemo(() => {
    const m = bday.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?$/);
    if (!m) return undefined;
    const mm = m[1].padStart(2, '0');
    const dd = m[2].padStart(2, '0');
    return m[3] ? `${m[3]}-${mm}-${dd}` : `${mm}-${dd}`;
  }, [bday]);

  const save = (another: boolean) => {
    addPerson({ name: name.trim(), ring, phone: phone.trim() || undefined, email: email.trim() || undefined, messenger: messengerName(messenger) || undefined, birthday, preferred, notes: note.trim() ? [note.trim()] : [] });
    setAdded((a) => [...a, name.trim()]);
    setName('');
    setPhone('');
    setEmail('');
    setMessenger('');
    setBday('');
    setNote('');
    if (!another) onDone();
  };

  return (
    <>
      {added.length > 0 && <Text style={{ color: colors.mint, fontWeight: '800', marginTop: 12 }}>✓ Added {added.join(', ')}</Text>}
      <Card style={{ marginTop: 16 }}>
        <Field label="Name" value={name} onChange={setName} placeholder="e.g. Mom, Jess, Uncle Dima" />
        <Text style={[type.label, { marginTop: 16 }]}>How close?</Text>
        <RingPicker ring={ring} onChange={setRing} />
      </Card>
      <Card style={{ marginTop: 14 }}>
        <Text style={type.h2}>Optional, but makes it magic</Text>
        <Field label="Phone" value={phone} onChange={setPhone} placeholder="+1 555 123 4567" keyboard="phone-pad" />
        <Field label="Email" value={email} onChange={setEmail} placeholder="name@example.com" keyboard="email-address" />
        <Text style={[type.label, { marginTop: 14 }]}>Best way to reach them</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {CHANNELS.map((c) => (
            <Chip key={c} label={`${CHANNEL_META[c].icon} ${CHANNEL_META[c].label}`} selected={preferred === c} onPress={() => setPreferred(c)} />
          ))}
        </View>
        {preferred === 'messenger' && <Field label="Messenger username" value={messenger} onChange={setMessenger} placeholder="e.g. jess.kim (from m.me/jess.kim)" keyboard="url" />}
        {CHANNEL_META[preferred].needs === 'phone' && !phone.trim() && <Text style={[type.dim, { marginTop: 6 }]}>{CHANNEL_META[preferred].label} needs their phone number above.</Text>}
        {preferred === 'email' && !email.trim() && <Text style={[type.dim, { marginTop: 6 }]}>Email needs their address above.</Text>}
        <Field label="Birthday" value={bday} onChange={setBday} placeholder="MM/DD or MM/DD/YYYY" keyboard="numbers-and-punctuation" />
        {!!bday && !birthday && <Text style={{ color: colors.coral, marginTop: 4 }}>Use MM/DD, like 04/23</Text>}
        <Field label="Something to remember" value={note} onChange={setNote} placeholder="e.g. Just started a new job" multiline />
      </Card>
      <Button label="Add to orbit" style={{ marginTop: 20 }} disabled={name.trim().length < 1} onPress={() => save(false)} />
      <Button kind="ghost" label="Add and start another" disabled={name.trim().length < 1} onPress={() => save(true)} />
    </>
  );
}

function FromContacts({ onDone }: { onDone: () => void }) {
  const { people } = useStore();
  const [list, setList] = useState<C[] | null>(null);
  const [error, setError] = useState<string>();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Record<string, Ring>>({});

  useEffect(() => {
    (async () => {
      try {
        const perm = await Contacts.requestPermissionsAsync();
        if (perm.status !== 'granted') {
          setError('Contacts access was not allowed. You can still add people by name.');
          return;
        }
        const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Emails, Contacts.Fields.Birthday, Contacts.Fields.Image], sort: Contacts.SortTypes.FirstName });
        const existing = new Set(people.map((p) => p.name.toLowerCase()));
        setList(
          data
            .filter((c) => c.name && !existing.has(c.name.toLowerCase()))
            .map((c) => ({
              id: c.id ?? c.name,
              name: c.name,
              phone: c.phoneNumbers?.[0]?.number,
              email: c.emails?.[0]?.email,
              photo: c.imageAvailable ? c.image?.uri : undefined,
              birthday: c.birthday?.month !== undefined && c.birthday?.day ? `${String(c.birthday.month + 1).padStart(2, '0')}-${String(c.birthday.day).padStart(2, '0')}` : undefined,
            })),
        );
      } catch (e: any) {
        setError(e?.message ?? 'Could not read contacts.');
      }
    })();
  }, []);

  const shown = (list ?? []).filter((c) => c.name.toLowerCase().includes(q.toLowerCase())).slice(0, 200);
  const count = Object.keys(picked).length;

  if (error) return <Text style={[type.dim, { marginTop: 20 }]}>{error}</Text>;
  if (!list) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.violet} />;

  return (
    <>
      <Text style={[type.dim, { marginTop: 12 }]}>Tap a person to add them. Tap again to choose how close. Start with 5 to 10.</Text>
      <TextInput value={q} onChangeText={setQ} placeholder="Search contacts" placeholderTextColor={colors.inkFaint} style={{ marginTop: 12, backgroundColor: colors.card, borderRadius: radius.md, padding: 14, fontSize: 16, color: colors.ink }} />
      {shown.map((c) => {
        const r = picked[c.id];
        const on = r !== undefined;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${c.name}${on ? `, ${RINGS[r].name}` : ''}`}
            onPress={() =>
              setPicked((p) => {
                const n = { ...p };
                if (!on) n[c.id] = 1;
                else if (r === 1) n[c.id] = 0;
                else if (r === 0) n[c.id] = 2;
                else delete n[c.id];
                return n;
              })
            }
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line }}
          >
            <Avatar name={c.name} photo={c.photo} color={on ? RING_COLORS[r] : colors.inkFaint} size={36} />
            <Text style={[type.body, { flex: 1, fontWeight: on ? '800' : '500' }]}>{c.name}</Text>
            {on && <Text style={{ color: RING_COLORS[r], fontWeight: '800' }}>{RINGS[r].short}</Text>}
          </Pressable>
        );
      })}
      <Button
        label={count ? `Add ${count} ${count === 1 ? 'person' : 'people'}` : 'Pick a few people'}
        disabled={!count}
        style={{ marginTop: 20 }}
        onPress={() => {
          for (const c of list) {
            const r = picked[c.id];
            if (r === undefined) continue;
            addPerson({ name: c.name, ring: r, phone: c.phone, email: c.email, birthday: c.birthday, photo: c.photo, preferred: c.phone ? 'text' : c.email ? 'email' : undefined });
          }
          onDone();
        }}
      />
    </>
  );
}
