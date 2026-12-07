import { TextStyle } from 'react-native';
import { Colors } from './colors';

export const Typography = {
  // Headings
  h1: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    color: Colors.textPrimary,
  } as TextStyle,
  h2: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    color: Colors.textPrimary,
  } as TextStyle,
  h3: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: Colors.textPrimary,
  } as TextStyle,
  h4: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: Colors.textPrimary,
  } as TextStyle,

  // Body
  bodyLarge: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '400',
    color: Colors.textPrimary,
  } as TextStyle,
  bodyMedium: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
    color: Colors.textPrimary,
  } as TextStyle,
  bodySmall: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
    color: Colors.textSecondary,
  } as TextStyle,

  // Labels & Subtitles
  subtitle: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: Colors.textSecondary,
  } as TextStyle,
  caption: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: Colors.textSecondary,
  } as TextStyle,
  button: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    color: Colors.textInverse,
  } as TextStyle,
  metricValue: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '700',
    color: Colors.textPrimary,
  } as TextStyle,
  metricUnit: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: Colors.textSecondary,
  } as TextStyle,
} as const;

