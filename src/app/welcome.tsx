import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Orbit } from '../components/Orbit';
import { Button } from '../components/ui';
import { addSamples, updateSettings, useStore } from '../lib/store';
import type { Person } from '../lib/types';
import { colors } from '../theme';

const ago = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
const DEMO: Person[] = [
  { id: 'a', name: 'Mom', ring: 0, color: '#FF8A65', notes: [], gifts: [], log: [{ at: ago(2), channel: 'call' }], createdAt: ago(100) },
  { id: 'b', name: 'Best Friend', ring: 0, color: '#8E7CFF', notes: [], gifts: [], log: [{ at: ago(12), channel: 'text' }], createdAt: ago(100) },
  { id: 'c', name: 'Sister Kate', ring: 1, color: '#4FC3F7', notes: [], gifts: [], log: [{ at: ago(10), channel: 'text' }], createdAt: ago(100) },
  { id: 'd', name: 'Grandpa Joe', ring: 1, color: '#FFB547', notes: [], gifts: [], log: [{ at: ago(55), channel: 'call' }], createdAt: ago(100) },
  { id: 'e', name: 'Old Roommate', ring: 2, color: '#18B47B', notes: [], gifts: [], log: [{ at: ago(200), channel: 'text' }], createdAt: ago(300) },
  { id: 'f', name: 'Mentor Ana', ring: 2, color: '#F06292', notes: [], gifts: [], log: [{ at: ago(30), channel: 'email' }], createdAt: ago(300) },
  { id: 'g', name: 'Cousin Max', ring: 1, color: '#7986CB', notes: [], gifts: [], log: [{ at: ago(20), channel: 'text' }], createdAt: ago(300) },
];

export default function Welcome() {
  const { people } = useStore();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const w = Math.min(width, 520);
  const go = () => {
    updateSettings({ onboarded: true });
  };

  return (
    <LinearGradient colors={[colors.space2, colors.space]} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 30, alignItems: 'center', minHeight: height }}>
        <View style={{ width: w, paddingHorizontal: 24, alignItems: 'center' }}>
          <Orbit people={DEMO} size={Math.min(w - 40, height * 0.42, 360)} />
          <Text style={{ color: '#fff', fontSize: 34, fontWeight: '900', textAlign: 'center', marginTop: 12, letterSpacing: -0.5 }}>Keep your people close.</Text>
          <Text style={{ color: '#C9C4F2', fontSize: 17, textAlign: 'center', marginTop: 10, lineHeight: 24 }}>
            Close Orbit notices who you're drifting from and hands you the perfect message to send. Everything stays on your phone.
          </Text>
          <View style={{ width: '100%', gap: 10, marginTop: 28 }}>
            {Platform.OS !== 'web' && (
              <Button
                label="Add people from my contacts"
                icon="📇"
                onPress={() => {
                  go();
                  router.replace({ pathname: '/add', params: { from: 'contacts' } });
                }}
              />
            )}
            <Button
              kind={Platform.OS === 'web' ? 'primary' : 'light'}
              label="Add someone by name"
              icon="＋"
              onPress={() => {
                go();
                router.replace('/add');
              }}
            />
            <Button
              kind="light"
              label={people.length ? 'Go to my orbit' : 'Look around with sample people'}
              onPress={() => {
                if (!people.length) addSamples();
                go();
                router.replace('/');
              }}
            />
          </View>
          <Text style={{ color: '#8F89C9', fontSize: 13, textAlign: 'center', marginTop: 18 }}>No account. No server. Your contacts never leave this device.</Text>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}
