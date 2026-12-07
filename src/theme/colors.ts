export const Colors = {
  // Brand colors requested by design spec
  primary: '#16A085',
  primaryDark: '#0E6655',
  primaryLight: '#E8F8F5',
  secondary: '#D9F3E8',
  secondaryDark: '#A3E4D7',

  // Background & Surfaces
  background: '#F7FAF8',
  card: '#FFFFFF',
  cardSubtle: '#F0F5F3',
  surfaceHover: '#EBF3EF',

  // Typography
  textPrimary: '#172B26',
  textSecondary: '#75847E',
  textTertiary: '#A2B0AB',
  textInverse: '#FFFFFF',

  // Borders & Dividers
  border: '#E7EFEB',
  borderLight: '#F2F7F4',
  borderFocus: '#16A085',

  // Functional & Metrics
  warning: '#F39C56',
  calories: '#F39C56',
  water: '#2980B9',
  waterLight: '#EBF5FB',
  activity: '#27AE60',
  activityLight: '#EAFAF1',
  sleep: '#8E44AD',
  sleepLight: '#F4ECF7',
  heart: '#E74C3C',
  heartLight: '#FDEDEC',
  error: '#E74C3C',
  success: '#2ECC71',

  // Overlays
  overlay: 'rgba(23, 43, 38, 0.45)',
  tint: '#16A085',
  tabIconDefault: '#75847E',
  tabIconSelected: '#16A085',
} as const;

export type ColorName = keyof typeof Colors;

