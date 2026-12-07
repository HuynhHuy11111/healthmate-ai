import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MealRecord } from '@/types/nutrition';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { formatCalories } from '@/utils/formatters';

interface MealItemCardProps {
  meal: MealRecord;
  onToggleCompleted: (id: string) => void;
  onPressDetails?: (id: string) => void;
}

const getMealIcon = (type: MealRecord['type']) => {
  switch (type) {
    case 'breakfast':
      return 'sunny-outline';
    case 'lunch':
      return 'restaurant-outline';
    case 'snack':
      return 'nutrition-outline';
    case 'dinner':
      return 'moon-outline';
  }
};

export const MealItemCard: React.FC<MealItemCardProps> = ({
  meal,
  onToggleCompleted,
  onPressDetails,
}) => {
  return (
    <View style={[styles.container, Shadows.card]}>
      <View style={styles.topRow}>
        <View style={styles.mealInfo}>
          <View
            style={[
              styles.iconWrapper,
              meal.completed ? styles.iconCompleted : styles.iconPending,
            ]}>
            <Ionicons
              name={getMealIcon(meal.type)}
              size={18}
              color={meal.completed ? Colors.primary : Colors.warning}
            />
          </View>
          <View>
            <Text style={styles.title}>{meal.title}</Text>
            <Text style={styles.time}>{meal.time} • {meal.recommendedCalorieRange}</Text>
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => onToggleCompleted(meal.id)}
          style={[
            styles.checkButton,
            meal.completed && styles.checkButtonActive,
          ]}>
          {meal.completed && (
            <Ionicons name="checkmark" size={16} color="#FFFFFF" />
          )}
        </TouchableOpacity>
      </View>

      {/* Foods list preview */}
      <View style={styles.foodList}>
        {meal.items.map((food) => (
          <View key={food.id} style={styles.foodRow}>
            <Text style={styles.foodName} numberOfLines={1}>
              • {food.name} ({food.servingSize})
            </Text>
            <Text style={styles.foodCal}>{food.calories} kcal</Text>
          </View>
        ))}
      </View>

      <View style={styles.footer}>
        <View style={styles.macroPill}>
          <Text style={styles.macroPillText}>
            P: {meal.totalProteinG}g • C: {meal.totalCarbsG}g • F: {meal.totalFatG}g
          </Text>
        </View>

        <View style={styles.calPill}>
          <Text style={styles.calPillText}>{formatCalories(meal.totalCalories)}</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: Spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  mealInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  iconWrapper: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCompleted: {
    backgroundColor: Colors.secondary,
  },
  iconPending: {
    backgroundColor: '#FEF5EE',
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  time: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  checkButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkButtonActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  foodList: {
    paddingVertical: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    gap: 4,
  },
  foodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  foodName: {
    fontSize: 13,
    color: Colors.textSecondary,
    flex: 1,
    paddingRight: Spacing.sm,
  },
  foodCal: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.sm,
    paddingTop: Spacing.xs + 2,
  },
  macroPill: {
    backgroundColor: Colors.background,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.round,
  },
  macroPillText: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  calPill: {
    backgroundColor: '#FEF5EE',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.round,
  },
  calPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.warning,
  },
});

