import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, StyleProp, ViewStyle } from 'react-native';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { ProgressBar } from './ProgressBar';

interface StatCardProps {
  title: string;
  value: string | number;
  unit?: string;
  target?: string;
  icon: React.ReactNode;
  iconBgColor?: string;
  accentColor?: string;
  progress?: number;
  trend?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  unit,
  target,
  icon,
  iconBgColor = Colors.primaryLight,
  accentColor = Colors.primary,
  progress,
  trend,
  onPress,
  style,
}) => {
  const CardWrapper = onPress ? TouchableOpacity : View;

  return (
    <CardWrapper
      activeOpacity={0.82}
      onPress={onPress}
      style={[styles.container, Shadows.card, style]}>
      <View style={styles.headerRow}>
        <View style={[styles.iconWrapper, { backgroundColor: iconBgColor }]}>
          {icon}
        </View>
        {trend && (
          <View style={styles.trendBadge}>
            <Text style={styles.trendText}>{trend}</Text>
          </View>
        )}
      </View>

      <Text style={styles.title}>{title}</Text>

      <View style={styles.valueRow}>
        <Text style={styles.value}>{value}</Text>
        {unit && <Text style={styles.unit}>{unit}</Text>}
      </View>

      {progress !== undefined && (
        <View style={styles.progressContainer}>
          <ProgressBar progress={progress} color={accentColor} height={6} />
        </View>
      )}

      {target && <Text style={styles.targetText}>{target}</Text>}
    </CardWrapper>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md + 2,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    flex: 1,
    minWidth: 140,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  iconWrapper: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trendBadge: {
    backgroundColor: Colors.secondary,
    paddingHorizontal: Spacing.xs + 2,
    paddingVertical: 2,
    borderRadius: BorderRadius.round,
  },
  trendText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  title: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: Spacing.xs,
  },
  value: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  unit: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginLeft: 4,
  },
  progressContainer: {
    marginTop: Spacing.xs,
    marginBottom: 4,
  },
  targetText: {
    fontSize: 11,
    fontWeight: '400',
    color: Colors.textTertiary,
    marginTop: 2,
  },
});

