import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, Switch, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Field } from '../components/Field';
import { BackButton, Button, Card, Chip } from '../components/ui';
import { exportBackup, importFile } from '../lib/backup';
import { matchContacts } from '../lib/contacts';
import { cancelNudges, scheduleDailyNudge } from '../lib/nudges';
import { addSamples, removeSamples, updateSettings, useStore } from '../lib/store';
import { colors, type } from '../theme';

const HOURS = [8, 12, 18, 20];
const hourLabel = (h: number) => (h === 12 ? 'Noon' : h < 12 ? `${h} AM` : `${h - 12} PM`);

const SCAN_CMD = 'curl -fsSL https://close-orbit.vercel.app/orbit-scan.sh | sh';

export default function Settings() {
  const { settings, people } = useStore();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const w = Math.min(width, 640);
  const [name, setName] = useState(settings.myName ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [matchMsg, setMatchMsg] = useState<string | null>(null);
  const samples = people.filter((p) => p.sample).length;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const setNudges = async (on: boolean, hour = settings.nudgeHour) => {
    if (!on) {
      await cancelNudges();
      updateSettings({ nudgesOn: false });
      return;
    }
    const ok = await scheduleDailyNudge(hour);
    updateSettings({ nudgesOn: ok, nudgeHour: hour });
    if (!ok) setMsg(Platform.OS === 'web' ? 'Daily nudges work in the phone app. On the web, just open Orbit when you have a minute.' : 'Notifications are off for Orbit. You can turn them on in your phone settings.');
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 48, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
      <View style={{ width: w, paddingHorizontal: 20, gap: 16 }}>
        <BackButton onPress={back} />
        <Text style={type.h1}>Settings</Text>

        <Card>
          <Text style={type.h2}>You</Text>
          <Field label="Your first name (for greetings)" value={name} onChange={setName} placeholder="Optional" />
          <Button small style={{ marginTop: 12, alignSelf: 'flex-start' }} label="Save" disabled={name === (settings.myName ?? '')} onPress={() => updateSettings({ myName: name.trim() || undefined })} />
        </Card>

        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text style={type.h2}>One gentle daily nudge</Text>
              <Text style={type.dim}>Who's due, with a message ready. Plus a heads-up for birthdays, holidays and big days.</Text>
            </View>
            <Switch value={settings.nudgesOn} onValueChange={(v) => setNudges(v)} trackColor={{ true: colors.violet, false: colors.line }} accessibilityLabel="Daily nudge" />
          </View>
          {settings.nudgesOn && (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {HOURS.map((h) => (
                <Chip key={h} label={hourLabel(h)} selected={settings.nudgeHour === h} onPress={() => setNudges(true, h)} />
              ))}
            </View>
          )}
          {!!msg && <Text style={{ color: colors.inkDim }}>{msg}</Text>}
        </Card>

        {Platform.OS !== 'web' && (
          <Card style={{ gap: 10 }}>
            <Text style={type.h2}>Photos and birthdays from Contacts</Text>
            <Text style={type.dim}>Matches the people in your orbit with your contacts and fills in their photos, birthdays and missing numbers. Duplicate contact cards are merged.</Text>
            <Button
              small
              style={{ alignSelf: 'flex-start' }}
              label="Match with my contacts"
              onPress={async () => {
                const r = await matchContacts().catch(() => null);
                setMatchMsg(r === 'denied' ? 'Contacts access is off for Orbit. You can turn it on in your phone settings.' : r ? `Matched ${r.matched} people: ${r.photos} new photos, ${r.birthdays} new birthdays.` : 'Could not read your contacts.');
              }}
            />
            {!!matchMsg && <Text style={{ color: colors.mint, fontWeight: '700' }}>{matchMsg}</Text>}
          </Card>
        )}

        <Card style={{ gap: 10 }}>
          <Text style={type.h2}>Bring in your history</Text>
          <Text style={type.dim}>
            Have a Mac? It fills in your orbit from your texts, iPhone calls and WhatsApp: when you talk and how often, plus what people talk about and dates they mention (a wedding, an exam, a trip). Your messages are read on the Mac only. The file holds just topic words and dates, never what was said.
          </Text>
          <Text style={type.body}>1. On your Mac, open Terminal and paste:</Text>
          <Text selectable style={[type.dim, { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 13, backgroundColor: colors.bg, padding: 10, borderRadius: 10 }]}>
            {SCAN_CMD}
          </Text>
          <Button kind="ghost" small label={copied ? 'Copied ✓' : 'Copy command'} onPress={async () => { await Clipboard.setStringAsync(SCAN_CMD); setCopied(true); }} />
          <Text style={type.body}>2. AirDrop the file it puts on your Desktop to this phone.</Text>
          <Text style={type.body}>3. Tap Import a file and pick it.</Text>
          <Button kind="secondary" icon="📥" label="Import a file" onPress={async () => setImportMsg(await importFile())} />
          {!!importMsg && <Text style={{ color: colors.mint, fontWeight: '800' }}>{importMsg}</Text>}
          <Button kind="secondary" icon="💾" label="Save a backup" onPress={() => exportBackup()} />
        </Card>

        <Card style={{ gap: 10 }}>
          <Text style={type.h2}>Sample people</Text>
          {samples > 0 ? (
            <>
              <Text style={type.dim}>You have {samples} sample people to play with. They disappear on their own when you add your first real person.</Text>
              <Button kind="secondary" label="Remove sample people" onPress={() => { removeSamples(); if (people.length === samples) router.replace('/welcome'); }} />
            </>
          ) : (
            <Button kind="secondary" label="Add sample people to explore" onPress={() => addSamples()} />
          )}
          <Button kind="ghost" label="Replay the welcome" onPress={() => router.push('/welcome')} />
        </Card>

        <Card style={{ gap: 6, backgroundColor: colors.violetSoft }}>
          <Text style={type.h2}>🔒 Private by design</Text>
          <Text style={type.dim}>Everything lives only on this device. No account, no servers, no tracking. Your people, notes, and gift ideas never leave your phone unless you save a backup.</Text>
        </Card>
      </View>
    </ScrollView>
  );
}
