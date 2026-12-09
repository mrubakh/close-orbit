export const colors = {
  bg: '#F6F4FF',
  card: '#FFFFFF',
  ink: '#1D1A3A',
  inkDim: '#5B5780',
  inkFaint: '#9692B8',
  line: '#E6E2F6',
  violet: '#6B4EFF',
  violetSoft: '#EEEAFF',
  space: '#14123A',
  space2: '#231F5C',
  coral: '#FF6B57',
  amber: '#FFB547',
  mint: '#18B47B',
  star: '#FFFFFF',
};

export const RING_COLORS = ['#FF8A65', '#8E7CFF', '#4FC3F7'];

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 };

export const type = {
  hero: { fontSize: 36, fontWeight: '900' as const, color: colors.ink, letterSpacing: -0.5 },
  h1: { fontSize: 27, fontWeight: '900' as const, color: colors.ink, letterSpacing: -0.3 },
  h2: { fontSize: 18, fontWeight: '800' as const, color: colors.ink },
  body: { fontSize: 16, lineHeight: 23, color: colors.ink },
  dim: { fontSize: 15, lineHeight: 21, color: colors.inkDim },
  label: { fontSize: 12, fontWeight: '800' as const, letterSpacing: 1.1, color: colors.inkFaint, textTransform: 'uppercase' as const },
};

export const shadow = {
  shadowColor: '#2A1F7A',
  shadowOpacity: 0.1,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 4,
};
