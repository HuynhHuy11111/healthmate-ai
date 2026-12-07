import { Platform } from 'react-native';
import { Colors as HealthColors } from '@/theme/colors';

export const Colors = {
  light: {
    text: HealthColors.textPrimary,
    background: HealthColors.background,
    backgroundElement: HealthColors.secondary,
    backgroundSelected: HealthColors.primaryLight,
    textSecondary: HealthColors.textSecondary,
    tint: HealthColors.primary,
  },
  dark: {
    text: '#FFFFFF',
    background: '#121F1B',
    backgroundElement: '#1C2F29',
    backgroundSelected: '#26423A',
    textSecondary: '#A0AEA9',
    tint: HealthColors.primary,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    serif: 'Georgia, Cambria, "Times New Roman", Times, serif',
    rounded: 'system-ui, sans-serif',
    mono: 'Menlo, Monaco, Consolas, "Courier New", monospace',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 60, android: 75 }) ?? 70;
export const MaxContentWidth = 600;
