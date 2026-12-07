import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TextStyle, StyleProp } from 'react-native';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';

export type BadgeVariant = 'primary' | 'secondary' | 'warning' | 'water' | 'success' | 'outline';

interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export const Badge: React.FC<BadgeProps> = ({
  label,
  variant = 'primary',
  icon,
  style,
  textStyle,
}) => {
  const getContainerStyle = (): ViewStyle[] => {
    const list: ViewStyle[] = [styles.base];
    switch (variant) {
      case 'primary':
        list.push(styles.primary);
        break;
      case 'secondary':
        list.push(styles.secondary);
        break;
      case 'warning':
        list.push(styles.warning);
        break;
      case 'water':
        list.push(styles.water);
        break;
      case 'success':
        list.push(styles.success);
        break;
      case 'outline':
        list.push(styles.outline);
        break;
    }
    return list;
  };

  const getTextStyle = (): TextStyle[] => {
    const list: TextStyle[] = [styles.text];
    switch (variant) {
      case 'primary':
        list.push(styles.textPrimary);
        break;
      case 'secondary':
        list.push(styles.textSecondary);
        break;
      case 'warning':
        list.push(styles.textWarning);
        break;
      case 'water':
        list.push(styles.textWater);
        break;
      case 'success':
        list.push(styles.textSuccess);
        break;
      case 'outline':
        list.push(styles.textOutline);
        break;
    }
    return list;
  };

  return (
    <View style={[getContainerStyle(), style]}>
      {icon && <View style={styles.icon}>{icon}</View>}
      <Text style={[getTextStyle(), textStyle]}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.round,
    alignSelf: 'flex-start',
  },
  icon: {
    marginRight: Spacing.xs,
  },
  text: {
    fontSize: 11,
    fontWeight: '600',
  },
  primary: {
    backgroundColor: Colors.primaryLight,
  },
  textPrimary: {
    color: Colors.primaryDark,
  },
  secondary: {
    backgroundColor: Colors.secondary,
  },
  textSecondary: {
    color: Colors.primaryDark,
  },
  warning: {
    backgroundColor: '#FEF5EE',
  },
  textWarning: {
    color: Colors.warning,
  },
  water: {
    backgroundColor: Colors.waterLight,
  },
  textWater: {
    color: Colors.water,
  },
  success: {
    backgroundColor: '#EAFBF0',
  },
  textSuccess: {
    color: Colors.activity,
  },
  outline: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  textOutline: {
    color: Colors.textSecondary,
  },
});

