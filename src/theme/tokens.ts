/** ACRILIS design tokens — restrained, Apple-inspired palette with neutral greys and one accent. */

export const ACCENTS = {
  graphite: { light: '#1C1C1E', dark: '#F2F2F7', label: 'Graphite' },
  blue: { light: '#007AFF', dark: '#0A84FF', label: 'Blue' },
  indigo: { light: '#5856D6', dark: '#5E5CE6', label: 'Indigo' },
  green: { light: '#248A3D', dark: '#30D158', label: 'Green' },
  orange: { light: '#C93400', dark: '#FF9F0A', label: 'Orange' },
  pink: { light: '#D30F45', dark: '#FF375F', label: 'Pink' },
  teal: { light: '#0071A4', dark: '#40C8E0', label: 'Teal' },
} as const;
export type AccentKey = keyof typeof ACCENTS;

const light = {
  background: '#F2F2F4',
  surface: '#FFFFFF',
  surfaceAlt: '#F7F7F9',
  elevated: '#FFFFFF',
  inverse: '#111113',
  onInverse: '#FFFFFF',
  hero: '#111113',
  onHero: '#FFFFFF',
  text: '#0B0B0D',
  textSecondary: '#6B6B73',
  textTertiary: '#A1A1A8',
  separator: 'rgba(60,60,67,0.12)',
  border: 'rgba(60,60,67,0.10)',
  fill: 'rgba(120,120,128,0.12)',
  success: '#1F9D55',
  warning: '#C77700',
  danger: '#D92D20',
  info: '#0A6CFF',
  successBg: 'rgba(31,157,85,0.12)',
  warningBg: 'rgba(199,119,0,0.12)',
  dangerBg: 'rgba(217,45,32,0.10)',
  infoBg: 'rgba(10,108,255,0.10)',
  shadow: '#000000',
  overlay: 'rgba(0,0,0,0.35)',
  tabBar: '#151517',
  tabBarActive: '#FFFFFF',
  tabBarIcon: '#8E8E93',
};

const dark: typeof light = {
  background: '#000000',
  surface: '#141416',
  surfaceAlt: '#1C1C1E',
  elevated: '#1F1F22',
  inverse: '#F2F2F7',
  onInverse: '#0B0B0D',
  hero: '#1F1F23',
  onHero: '#F5F5F7',
  text: '#F5F5F7',
  textSecondary: '#A1A1A8',
  textTertiary: '#6B6B73',
  separator: 'rgba(84,84,88,0.45)',
  border: 'rgba(255,255,255,0.08)',
  fill: 'rgba(120,120,128,0.24)',
  success: '#32D74B',
  warning: '#FFB340',
  danger: '#FF6961',
  info: '#64A8FF',
  successBg: 'rgba(50,215,75,0.16)',
  warningBg: 'rgba(255,179,64,0.16)',
  dangerBg: 'rgba(255,105,97,0.16)',
  infoBg: 'rgba(100,168,255,0.16)',
  shadow: '#000000',
  overlay: 'rgba(0,0,0,0.6)',
  tabBar: '#1C1C1E',
  tabBarActive: '#F5F5F7',
  tabBarIcon: '#8E8E93',
};

export const palettes = { light, dark };
export type Palette = typeof light & { accent: string; onAccent: string };

/** 4-pt spacing scale */
export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, huge: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, xxl: 28, pill: 999 } as const;

export const type = {
  largeTitle: { fontSize: 32, lineHeight: 38, fontWeight: '700' as const, letterSpacing: 0.2 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700' as const },
  title2: { fontSize: 20, lineHeight: 25, fontWeight: '600' as const },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' as const },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' as const },
  callout: { fontSize: 15, lineHeight: 20, fontWeight: '400' as const },
  subhead: { fontSize: 14, lineHeight: 19, fontWeight: '500' as const },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const },
  money: { fontSize: 34, lineHeight: 40, fontWeight: '700' as const, fontVariant: ['tabular-nums' as const] },
};
export type TypeVariant = keyof typeof type;

/** Category colors used for charts — tuned to be distinguishable in both themes. */
export const chartColors = ['#0A84FF', '#30B0C7', '#34C759', '#FF9F0A', '#FF375F', '#AF52DE', '#5E5CE6', '#A2845E', '#64D2FF', '#FFD60A'];

export const MIN_TOUCH = 44;
