import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { formatNumber } from '@/utils/formatters';
import { formatNutritionGrams, formatNutritionNumber } from '@/utils/nutritionDisplay';

interface CalorieRingCardProps {
  title?: string;
  consumedCalories: number;
  targetCalories: number;
  burnedCalories: number;
  proteinCurrentG: number;
  proteinTargetG?: number;
  carbsCurrentG: number;
  carbsTargetG?: number;
  fatCurrentG: number;
  fatTargetG?: number;
  onPressDetails?: () => void;
}

export const CalorieRingCard: React.FC<CalorieRingCardProps> = ({
  title = 'Năng lượng hôm nay',
  consumedCalories,
  targetCalories,
  burnedCalories,
  proteinCurrentG,
  proteinTargetG,
  carbsCurrentG,
  carbsTargetG,
  fatCurrentG,
  fatTargetG,
  onPressDetails,
}) => {
  const remaining = Math.max(0, targetCalories - consumedCalories + burnedCalories);
  const progressPercent = Math.min(
    100,
    targetCalories > 0 ? Math.round((consumedCalories / targetCalories) * 100) : 0
  );

  return (
    <View style={[styles.container, Shadows.elevated]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.iconCircle}>
            <Ionicons name="flame" size={18} color={Colors.calories} />
          </View>
          <Text style={styles.title}>{title}</Text>
        </View>

        {onPressDetails && (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onPressDetails}
            style={styles.detailButton}>
            <Text style={styles.detailText}>Chi tiết</Text>
            <Ionicons name="chevron-forward" size={14} color={Colors.primary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Main Metric Showcase */}
      <View style={styles.metricShowcase}>
        <View style={styles.remainingBox}>
          <Text style={styles.remainingValue}>{formatNutritionNumber(remaining)}</Text>
          <Text style={styles.remainingLabel}>kcal còn lại</Text>
        </View>

        <View style={styles.dividerVertical} />

        <View style={styles.equationColumn}>
          <View style={styles.equationRow}>
            <View style={[styles.dot, { backgroundColor: Colors.primary }]} />
            <Text style={styles.eqLabel}>Mục tiêu:</Text>
            <Text style={styles.eqValue}>{formatNumber(targetCalories)} kcal</Text>
          </View>

          <View style={styles.equationRow}>
            <View style={[styles.dot, { backgroundColor: Colors.warning }]} />
            <Text style={styles.eqLabel}>Đã nạp:</Text>
            <Text style={styles.eqValue}>-{formatNutritionNumber(consumedCalories)} kcal</Text>
          </View>

          <View style={styles.equationRow}>
            <View style={[styles.dot, { backgroundColor: Colors.activity }]} />
            <Text style={styles.eqLabel}>Đốt cháy:</Text>
            <Text style={styles.eqValue}>+{formatNumber(burnedCalories)} kcal</Text>
          </View>
        </View>
      </View>

      {/* Main Overall Progress */}
      <View style={styles.progressWrap}>
        <ProgressBar
          progress={progressPercent}
          color={Colors.primary}
          height={10}
        />
        <View style={styles.progressFooter}>
          <Text style={styles.progressFooterText}>
            Tiến độ nạp: {progressPercent}%
          </Text>
          <Text style={styles.progressFooterText}>
            Mục tiêu: {formatNumber(targetCalories)} kcal
          </Text>
        </View>
      </View>

      {/* Macro Breakdown */}
      <View style={styles.macroContainer}>
        {/* Protein */}
        <View style={styles.macroCol}>
          <View style={styles.macroHeader}>
            <Text style={styles.macroName}>Đạm (P)</Text>
            <Text style={styles.macroAmount}>
              {proteinTargetG ? `${proteinCurrentG}/${proteinTargetG}g` : formatNutritionGrams(proteinCurrentG)}
            </Text>
          </View>
          {proteinTargetG && <ProgressBar
            progress={(proteinCurrentG / proteinTargetG) * 100}
            color="#E67E22"
            height={5}
          />}
        </View>

        {/* Carbs */}
        <View style={styles.macroCol}>
          <View style={styles.macroHeader}>
            <Text style={styles.macroName}>Tinh bột (C)</Text>
            <Text style={styles.macroAmount}>
              {carbsTargetG ? `${carbsCurrentG}/${carbsTargetG}g` : formatNutritionGrams(carbsCurrentG)}
            </Text>
          </View>
          {carbsTargetG && <ProgressBar
            progress={(carbsCurrentG / carbsTargetG) * 100}
            color="#3498DB"
            height={5}
          />}
        </View>

        {/* Fat */}
        <View style={styles.macroCol}>
          <View style={styles.macroHeader}>
            <Text style={styles.macroName}>Chất béo (F)</Text>
            <Text style={styles.macroAmount}>
              {fatTargetG ? `${fatCurrentG}/${fatTargetG}g` : formatNutritionGrams(fatCurrentG)}
            </Text>
          </View>
          {fatTargetG && <ProgressBar
            progress={(fatCurrentG / fatTargetG) * 100}
            color="#9B59B6"
            height={5}
          />}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xxl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FEF5EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  detailButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  detailText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
  },
  metricShowcase: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  remainingBox: {
    flex: 1.1,
    alignItems: 'center',
  },
  remainingValue: {
    fontSize: 32,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: -0.5,
  },
  remainingLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
    marginTop: 2,
  },
  dividerVertical: {
    width: 1,
    height: '80%',
    backgroundColor: Colors.border,
    marginHorizontal: Spacing.sm,
  },
  equationColumn: {
    flex: 1.4,
    gap: 6,
  },
  equationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  eqLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
    width: 60,
  },
  eqValue: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  progressWrap: {
    marginBottom: Spacing.md,
  },
  progressFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  progressFooterText: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  macroContainer: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  macroCol: {
    flex: 1,
  },
  macroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  macroName: {
    fontSize: 10,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  macroAmount: {
    fontSize: 10,
    color: Colors.textPrimary,
    fontWeight: '700',
  },
});

