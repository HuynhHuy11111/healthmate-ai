import React from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ViewStyle,
  StyleProp,
} from 'react-native';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';

export type CardVariant = 'default' | 'flat' | 'outlined' | 'subtle' | 'primaryTint';

interface CardProps {
  children: React.ReactNode;
  variant?: CardVariant;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  padding?: keyof typeof Spacing;
  radius?: keyof typeof BorderRadius;
}

export const Card: React.FC<CardProps> = ({
  children,
  variant = 'default',
  onPress,
  style,
  padding = 'lg',
  radius = 'xl',
}) => {
  const getContainerStyle = (): ViewStyle[] => {
    const list: ViewStyle[] = [
      styles.base,
      {
        padding: Spacing[padding],
        borderRadius: BorderRadius[radius],
      },
    ];

    switch (variant) {
      case 'default':
        list.push(styles.cardDefault, Shadows.card);
        break;
      case 'flat':
        list.push(styles.cardFlat);
        break;
      case 'outlined':
        list.push(styles.cardOutlined);
        break;
      case 'subtle':
        list.push(styles.cardSubtle);
        break;
      case 'primaryTint':
        list.push(styles.cardPrimaryTint);
        break;
    }

    return list;
  };

  if (onPress) {
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onPress}
        style={[getContainerStyle(), style]}>
        {children}
      </TouchableOpacity>
    );
  }

  return <View style={[getContainerStyle(), style]}>{children}</View>;
};

const styles = StyleSheet.create({
  base: {
    backgroundColor: Colors.card,
  },
  cardDefault: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  cardFlat: {
    backgroundColor: Colors.card,
  },
  cardOutlined: {
    backgroundColor: Colors.card,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  cardSubtle: {
    backgroundColor: Colors.cardSubtle,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  cardPrimaryTint: {
    backgroundColor: Colors.secondary,
    borderWidth: 1,
    borderColor: Colors.secondaryDark,
  },
});

