import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle, Image } from 'react-native';

import { colors, radius, shadow } from '../theme';

export function Button({ label, onPress, kind = 'primary', icon, style, small, disabled }: { label: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'ghost' | 'dark' | 'danger' | 'light'; icon?: string; style?: ViewStyle; small?: boolean; disabled?: boolean }) {
  const bg = { primary: colors.violet, secondary: colors.card, ghost: 'transparent', dark: colors.space, danger: colors.coral, light: 'rgba(255,255,255,0.1)' }[kind];
  const fg = kind === 'secondary' || kind === 'ghost' ? colors.ink : '#fff';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, paddingVertical: small ? 10 : 15, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        kind === 'secondary' && { borderWidth: 1.5, borderColor: colors.line },
        pressed && { transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {!!icon && <Text style={{ fontSize: small ? 14 : 16 }}>{icon}</Text>}
      <Text style={{ color: fg, fontWeight: '800', fontSize: small ? 14 : 16 }}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, color }: { label: string; selected?: boolean; onPress: () => void; color?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && { backgroundColor: color ?? colors.violet, borderColor: color ?? colors.violet }]}>
      <Text style={{ color: selected ? '#fff' : colors.ink, fontWeight: '700', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Avatar({ name, color, size = 44, photo }: { name: string; color: string; size?: number; photo?: string }) {
  if (photo) return <Image source={{ uri: photo }} accessibilityLabel={name} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
  const parts = name.replace(/\(.*\)/, '').trim().split(/\s+/);
  const ini = ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '900', fontSize: size * 0.38 }}>{ini}</Text>
    </View>
  );
}

export function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onPress} hitSlop={12} style={styles.back}>
      <Text style={{ fontSize: 22, color: colors.ink, marginTop: -2 }}>‹</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { borderRadius: radius.pill, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  chip: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.line },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, ...shadow },
  back: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', ...shadow },
});
