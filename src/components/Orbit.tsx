import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Image as SvgImage, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';

import { drift, health } from '../lib/cadence';
import type { Person } from '../lib/types';
import { colors, RING_COLORS } from '../theme';

type Props = { people: Person[]; size: number; onPress?: (id: string) => void; highlight?: string; still?: boolean };

function initials(name: string) {
  const parts = name.replace(/\(.*\)/, '').trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function Orbit({ people, size, onPress, highlight, still }: Props) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (still) return;
    const id = setInterval(() => setT((x) => x + 1), 80);
    return () => clearInterval(id);
  }, [still]);

  const c = size / 2;
  const maxR = size / 2 - 26;
  const ringR = [maxR * 0.32, maxR * 0.6, maxR * 0.86];

  const stars = useMemo(
    () =>
      Array.from({ length: 46 }, (_, i) => {
        const a = (i * 137.5 * Math.PI) / 180;
        const r = ((i * 53) % 100) / 100;
        return { x: c + Math.cos(a) * r * c * 1.4, y: c + Math.sin(a) * r * c * 1.4, s: (i % 3) * 0.5 + 0.6, o: 0.15 + ((i * 7) % 10) / 25 };
      }),
    [c],
  );

  const placed = useMemo(() => {
    const byRing: Person[][] = [[], [], []];
    [...people].sort((a, b) => a.id.localeCompare(b.id)).forEach((p) => byRing[p.ring].push(p));
    return byRing.flatMap((list, ring) =>
      list.map((p, i) => {
        const base = (i / Math.max(1, list.length)) * Math.PI * 2 + ring * 0.7;
        const d = drift(p);
        const outward = Math.max(0, Math.min(d - 1, 1.6)) * (maxR * 0.11);
        return { p, ring, base, r: ringR[ring] + outward, h: health(p) };
      }),
    );
  }, [people, ringR[0], maxR]);

  const dotR = Math.max(15, Math.min(22, size / 22));

  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`Your orbit with ${people.length} people`}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="sun" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFE29A" />
            <Stop offset="1" stopColor="#FFB547" />
          </RadialGradient>
          <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.coral} stopOpacity="0.55" />
            <Stop offset="1" stopColor={colors.coral} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        {stars.map((s, i) => (
          <Circle key={i} cx={s.x} cy={s.y} r={s.s} fill={colors.star} opacity={s.o} />
        ))}
        {ringR.map((r, i) => (
          <Circle key={i} cx={c} cy={c} r={r} stroke={RING_COLORS[i]} strokeOpacity={0.35} strokeWidth={1.5} strokeDasharray={i === 2 ? '3 6' : undefined} fill="none" />
        ))}
        <Circle cx={c} cy={c} r={dotR + 8} fill="url(#sun)" />
        <SvgText x={c} y={c + 5} textAnchor="middle" fontSize={14} fontWeight="800" fill={colors.space}>
          You
        </SvgText>
        {placed.map(({ p, ring, base, r, h }) => {
          const speed = [0.006, 0.0035, 0.002][ring];
          const a = base + t * speed;
          const x = c + Math.cos(a) * r;
          const y = c + Math.sin(a) * r;
          const hi = highlight === p.id;
          return (
            <G key={p.id} onPress={onPress ? () => onPress(p.id) : undefined}>
              {h === 'drifting' && <Circle cx={x} cy={y} r={dotR * 1.9} fill="url(#glow)" />}
              <Circle
                cx={x}
                cy={y}
                r={hi ? dotR + 4 : dotR}
                fill={p.color}
                stroke={h === 'drifting' ? colors.coral : h === 'due' ? colors.amber : '#FFFFFF'}
                strokeWidth={h === 'good' ? 2 : 3}
                opacity={h === 'drifting' ? 0.85 : 1}
              />
              {p.photo ? (
                <>
                  <Defs>
                    <ClipPath id={`ph-${p.id}`}>
                      <Circle cx={x} cy={y} r={(hi ? dotR + 4 : dotR) - 1.5} />
                    </ClipPath>
                  </Defs>
                  <SvgImage
                    href={{ uri: p.photo }}
                    x={x - dotR}
                    y={y - dotR}
                    width={dotR * 2}
                    height={dotR * 2}
                    preserveAspectRatio="xMidYMid slice"
                    clipPath={`url(#ph-${p.id})`}
                    opacity={h === 'drifting' ? 0.85 : 1}
                  />
                </>
              ) : (
                <SvgText x={x} y={y + 4.5} textAnchor="middle" fontSize={dotR * 0.72} fontWeight="800" fill="#FFFFFF">
                  {initials(p.name)}
                </SvgText>
              )}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}
