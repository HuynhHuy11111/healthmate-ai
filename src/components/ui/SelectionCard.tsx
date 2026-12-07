import React from 'react';
import {
  TouchableOpacity,
  View,
  Text,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';

interface SelectionCardProps {
  title: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  selected: boolean;
  onSelect: () => void;
  badge?: string;
  style?: StyleProp<ViewStyle>;
}

export const SelectionCard: React.FC<SelectionCardProps> = ({
  title,
  subtitle,
  icon,
  selected,
  onSelect,
  badge,
  style,
}) => {
  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onSelect}
      style={[
        styles.card,
        Shadows.subtle,
        selected ? styles.cardSelected : styles.cardUnselected,
        style,
      ]}>
      <View style={styles.contentRow}>
        {icon && (
          <View
            style={[
              styles.iconCircle,
              selected ? styles.iconCircleSelected : styles.iconCircleUnselected,
            ]}>
            <Ionicons
              name={icon}
              size={22}
              color={selected ? Colors.primary : Colors.textSecondary}
            />
          </View>
        )}

        <View style={styles.textColumn}>
          <View style={styles.titleRow}>
            <Text
              style={[
                styles.title,
                selected ? styles.titleSelected : styles.titleUnselected,
              ]}>
              {title}
            </Text>
            {badge && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{badge}</Text>
              </View>
            )}
          </View>

          {subtitle && (
            <Text
              style={[
                styles.subtitle,
                selected ? styles.subtitleSelected : styles.subtitleUnselected,
              ]}>
              {subtitle}
            </Text>
          )}
        </View>

        <View
          style={[
            styles.radioCircle,
            selected ? styles.radioCircleSelected : styles.radioCircleUnselected,
          ]}>
          {selected && <View style={styles.radioDot} />}
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.md + 2,
    marginBottom: Spacing.sm + 2,
    borderWidth: 1.5,
  },
  cardUnselected: {
    backgroundColor: '#FFFFFF',
    borderColor: Colors.border,
  },
  cardSelected: {
    backgroundColor: Colors.secondary,
    borderColor: Colors.primary,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  iconCircleUnselected: {
    backgroundColor: Colors.background,
  },
  iconCircleSelected: {
    backgroundColor: '#FFFFFF',
  },
  textColumn: {
    flex: 1,
    paddingRight: Spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  titleUnselected: {
    color: Colors.textPrimary,
  },
  titleSelected: {
    color: Colors.primaryDark,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  subtitleUnselected: {
    color: Colors.textSecondary,
  },
  subtitleSelected: {
    color: Colors.primaryDark,
    opacity: 0.85,
  },
  badge: {
    backgroundColor: '#FEF5EE',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: BorderRadius.round,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.warning,
  },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleUnselected: {
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
  },
  radioCircleSelected: {
    borderColor: Colors.primary,
    backgroundColor: '#FFFFFF',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
  },
});

