import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { useHealthData } from '@/hooks/useHealthData';
import { Button } from '@/components/ui/Button';
import { formatCalories } from '@/utils/formatters';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/apiClient';
import { getNutritionMealById } from '@/services/nutrition.service';
import { toMealCard } from '@/utils/nutritionDisplay';
import type { MealRecord, NutritionMeal } from '@/types/nutrition';

export default function MealDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { status, authUser } = useAuth();
  if (status === 'authenticated' && authUser) {
    return <AccountMealDetail key={`${authUser.id}:${id}`} id={id} />;
  }
  if (status === 'guest') return <GuestMealDetail id={id} />;
  return null;
}

function GuestMealDetail({ id }: { id: string }) {
  const { nutrition, toggleMealCompleted } = useHealthData();
  const meal = nutrition.meals.find((m) => m.id === id) || nutrition.meals[0];
  return <MealDetailContent meal={meal} onToggle={meal ? () => toggleMealCompleted(meal.id) : undefined} />;
}

function AccountMealDetail({ id }: { id: string }) {
  const { updateNutritionMeal } = useHealthData();
  const validId = /^[a-f0-9]{24}$/i.test(id);
  const [meal, setMeal] = useState<NutritionMeal | null>(null);
  const [loading, setLoading] = useState(validId);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const active = useRef(false);
  const savingRef = useRef(false);

  useEffect(() => {
    active.current = true;
    let current = true;
    if (!validId) {
      return () => { active.current = false; };
    }
    void getNutritionMealById(id).then(
      (result) => { if (current) setMeal(result); },
      (error: unknown) => {
        if (current && !(error instanceof ApiError && error.status === 404)) {
          setError('Không thể tải bữa ăn. Vui lòng thử lại.');
        }
      },
    ).finally(() => { if (current) setLoading(false); });
    return () => { current = false; active.current = false; };
  }, [id, retry, validId]);

  const toggle = async () => {
    if (!meal || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const result = await updateNutritionMeal(meal.id, { completed: !meal.completed });
      if (result && active.current) setMeal(result);
    } catch (error: unknown) {
      if (!active.current) return;
      if (error instanceof ApiError && error.status === 404) setMeal(null);
      else setError('Không thể cập nhật bữa ăn. Vui lòng thử lại.');
    } finally {
      savingRef.current = false;
      if (active.current) setSaving(false);
    }
  };

  return <MealDetailContent meal={meal ? toMealCard(meal) : undefined} loading={loading}
    saving={saving} error={error} onToggle={() => { void toggle(); }}
    onRetry={() => { setError(null); setLoading(true); setRetry((n) => n + 1); }} />;
}

function MealDetailContent({ meal, onToggle, loading = false, saving = false, error, onRetry }: {
  meal?: MealRecord;
  onToggle?: () => void;
  loading?: boolean;
  saving?: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.back()}
          style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Chi tiết bữa ăn</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}>
        {loading ? <ActivityIndicator color={Colors.primary} /> : !meal ? (
          <View>
            <Text style={styles.sectionTitle}>{error ?? 'Không tìm thấy bữa ăn.'}</Text>
            {error && onRetry && <Button title="Thử lại" onPress={onRetry} />}
          </View>
        ) : <>
        {/* Main Card */}
        <View style={[styles.mainCard, Shadows.card]}>
          <View style={styles.topRow}>
            <View>
              <Text style={styles.mealTitle}>{meal.title}</Text>
              <Text style={styles.mealTime}>Thời gian dự kiến: {meal.time}</Text>
            </View>

            <View style={styles.calBadge}>
              <Text style={styles.calText}>{formatCalories(meal.totalCalories)}</Text>
            </View>
          </View>

          {/* Macro breakdown */}
          <View style={styles.macroRow}>
            <View style={styles.macroBox}>
              <Text style={styles.macroLabel}>Chất đạm (P)</Text>
              <Text style={styles.macroValue}>{meal.totalProteinG}g</Text>
            </View>
            <View style={styles.macroBox}>
              <Text style={styles.macroLabel}>Tinh bột (C)</Text>
              <Text style={styles.macroValue}>{meal.totalCarbsG}g</Text>
            </View>
            <View style={styles.macroBox}>
              <Text style={styles.macroLabel}>Chất béo (F)</Text>
              <Text style={styles.macroValue}>{meal.totalFatG}g</Text>
            </View>
          </View>
        </View>

        {/* Food Items List */}
        <Text style={styles.sectionTitle}>Các món trong bữa:</Text>
        <View style={[styles.foodListCard, Shadows.subtle]}>
          {meal.items.map((item, index) => (
            <View
              key={item.id}
              style={[
                styles.foodItemRow,
                index < meal.items.length - 1 && styles.foodItemBorder,
              ]}>
              <View style={styles.foodInfo}>
                <Text style={styles.foodName}>{item.name}</Text>
                <Text style={styles.servingText}>Định lượng: {item.servingSize}</Text>
              </View>
              <Text style={styles.foodCal}>{item.calories.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} kcal</Text>
            </View>
          ))}
        </View>

        {/* Completion Action */}
        <View style={styles.actionSection}>
          {!!error && <Text style={styles.sectionTitle}>{error}</Text>}
          <Button
            title={meal.completed ? 'Đã hoàn thành bữa ăn ✓' : 'Đánh dấu đã ăn xong'}
            onPress={() => onToggle?.()}
            loading={saving}
            variant={meal.completed ? 'secondary' : 'primary'}
            size="lg"
            fullWidth
          />
        </View>
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  placeholder: {
    width: 40,
  },
  contentContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  mainCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xxl,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.lg,
  },
  mealTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  mealTime: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  calBadge: {
    backgroundColor: '#FEF5EE',
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.round,
  },
  calText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.warning,
  },
  macroRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  macroBox: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.lg,
    padding: Spacing.sm,
    alignItems: 'center',
  },
  macroLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  macroValue: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  foodListCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: Spacing.xl,
  },
  foodItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  foodItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  foodInfo: {
    flex: 1,
    paddingRight: Spacing.sm,
  },
  foodName: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  servingText: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  foodCal: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  actionSection: {
    marginTop: Spacing.md,
  },
});
