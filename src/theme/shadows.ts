import { Platform, ViewStyle } from 'react-native';

export const Shadows = {
  subtle: Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#172B26',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.04,
      shadowRadius: 6,
    },
    android: {
      elevation: 1.5,
    },
    default: {
      boxShadow: '0 2px 6px rgba(23, 43, 38, 0.04)',
    } as ViewStyle,
  }) as ViewStyle,

  card: Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#172B26',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
    },
    android: {
      elevation: 3,
    },
    default: {
      boxShadow: '0 4px 12px rgba(23, 43, 38, 0.06)',
    } as ViewStyle,
  }) as ViewStyle,

  elevated: Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#172B26',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.09,
      shadowRadius: 20,
    },
    android: {
      elevation: 6,
    },
    default: {
      boxShadow: '0 8px 20px rgba(23, 43, 38, 0.09)',
    } as ViewStyle,
  }) as ViewStyle,

  primaryGlow: Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#16A085',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 10,
    },
    android: {
      elevation: 4,
    },
    default: {
      boxShadow: '0 4px 10px rgba(22, 160, 133, 0.25)',
    } as ViewStyle,
  }) as ViewStyle,
};

