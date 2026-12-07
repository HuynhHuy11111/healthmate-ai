import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { useHealthData } from '@/hooks/useHealthData';
import { Avatar } from '@/components/ui/Avatar';
import { StatCard } from '@/components/ui/StatCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { AiInsightBanner } from '@/components/health/AiInsightBanner';
import { CalorieRingCard } from '@/components/health/CalorieRingCard';
import { MealItemCard } from '@/components/health/MealItemCard';
import { WorkoutItemCard } from '@/components/health/WorkoutItemCard';
import { getFormattedCurrentDate } from '@/utils/formatters';
import { useAuth } from '@/context/AuthContext';
import { formatNutritionWater, nutritionLocalDate, toMealCard } from '@/utils/nutritionDisplay';

export default function HomeScreen() {
  const router = useRouter();
  const { isGuest, authUser } = useAuth();
  const {
    user,
    nutrition: legacyNutrition,
    activity,
    sleep,
    toggleMealCompleted,
    stepProgressPct,
    activeMinutesProgressPct,
    sleepHours,
    sleepProgressPct,
    todaySleepSummary, todaySleepError, selectedSleepDate, loadDailySleep, loadWeeklySleep,
    healthProfile, nutritionDaily, nutritionLoadedUserId, nutritionLoadedDate,
    nutritionHasLoaded, nutritionRequestedDate, nutritionError, nutritionLoading,
    ensureDailyNutrition, refreshDailyNutrition, updateNutritionMeal,
    activityDaily, activityLoadedDate, activityLoadedUserId, activityLoading, activityError,
    refreshDailyActivity,
  } = useHealthData();

  const [refreshing, setRefreshing] = useState(false);
  const [mealError, setMealError] = useState<string | null>(null);
  const mealLock = React.useRef(false);
  const today = nutritionLocalDate();
  useFocusEffect(React.useCallback(() => {
    if (authUser?.id && !isGuest) {
      ensureDailyNutrition(today);
      void refreshDailyActivity(today);
    }
  }, [authUser?.id, ensureDailyNutrition, refreshDailyActivity, isGuest, today]));

  const todayActivity = !isGuest && authUser && activityLoadedUserId === authUser.id &&
    activityLoadedDate === today ? activityDaily : null;
  const activityReady = isGuest || todayActivity !== null;
  const workouts = isGuest ? activity.workouts : [...(todayActivity?.records ?? [])].reverse();
  const daily = !isGuest && authUser && nutritionHasLoaded &&
    nutritionLoadedUserId === authUser.id && nutritionLoadedDate === today ? nutritionDaily : null;
  const nutrition = isGuest ? legacyNutrition : daily && healthProfile ? {
    consumedCalories: daily.summary.caloriesConsumed,
    proteinCurrentG: daily.summary.proteinG,
    carbsCurrentG: daily.summary.carbsG,
    fatCurrentG: daily.summary.fatG,
    waterConsumedMl: daily.summary.waterConsumedMl,
    targetCalories: healthProfile.dailyCalorieTarget,
    waterTargetMl: healthProfile.dailyWaterTargetMl,
    burnedCalories: todayActivity?.summary.caloriesBurned ?? 0,
    meals: daily.meals.map(toMealCard),
  } : null;
  const waterProgressPct = nutrition && nutrition.waterTargetMl > 0
    ? Math.min(100, Math.round(nutrition.waterConsumedMl / nutrition.waterTargetMl * 100)) : 0;

  const handleMealToggle = async (id: string, completed: boolean) => {
    if (mealLock.current) return;
    mealLock.current = true;
    setMealError(null);
    try {
      await updateNutritionMeal(id, { completed: !completed });
    } catch {
      setMealError('Không thể cập nhật bữa ăn. Vui lòng thử lại.');
    } finally {
      mealLock.current = false;
    }
  };

  const onRefresh = React.useCallback(() => {
    if (!isGuest) {
      void refreshDailyNutrition(today);
      void refreshDailyActivity(today);
      if (selectedSleepDate === today) void loadDailySleep(today);
      void loadWeeklySleep(today);
      return;
    }
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 500);
  }, [isGuest, refreshDailyActivity, refreshDailyNutrition, loadDailySleep, loadWeeklySleep, selectedSleepDate, today]);

  const currentDateString = getFormattedCurrentDate();
  if (!user) return null;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isGuest ? refreshing : (nutritionLoading && nutritionRequestedDate === today) || activityLoading}
            onRefresh={onRefresh}
            colors={[Colors.primary]}
            tintColor={Colors.primary}
          />
        }>
        {/* Top Header: Greeting, Date & Profile Avatar */}
        <View style={styles.headerRow}>
          <View style={styles.greetingCol}>
            <Text style={styles.dateText}>{currentDateString}</Text>
            <Text style={styles.userNameText}>Chào {user.name} 👋</Text>
            <View style={styles.goalTagRow}>
              <Badge
                label={
                  user.healthGoal === 'weight_loss'
                    ? '🎯 Mục tiêu: Giảm mỡ & Giữ dáng'
                    : user.healthGoal === 'muscle_gain'
                    ? '🎯 Mục tiêu: Tăng cơ & Tăng cân'
                    : user.healthGoal === 'endurance'
                    ? '🎯 Mục tiêu: Cải thiện sức bền'
                    : '🎯 Mục tiêu: Duy trì thể lực'
                }
                variant="secondary"
              />
            </View>
          </View>

          <View style={styles.headerRight}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => router.push('/statistics')}
              style={styles.headerIconBtn}>
              <Ionicons name="bar-chart-outline" size={20} color={Colors.primary} />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => router.push('/(tabs)/profile')}>
              <Avatar
                uri={user.avatar}
                name={user.name}
                size="md"
                streak={user.streakDays}
              />
            </TouchableOpacity>
          </View>
        </View>

        {isGuest && (
          <Button
            title="Đăng nhập / Tạo tài khoản"
            onPress={() => router.push('/(auth)/login')}
            variant="primary"
            fullWidth
            style={styles.guestAuthCta}
          />
        )}

        {/* Quick Action Floating Bar */}
        <View style={[styles.quickActionBar, Shadows.card]}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => router.push('/(tabs)/nutrition')}
            style={styles.quickActionItem}>
            <View style={[styles.quickActionIconCircle, { backgroundColor: '#FEF5EE' }]}>
              <Ionicons name="restaurant-outline" size={18} color={Colors.calories} />
            </View>
            <Text style={styles.quickActionLabel}>+ Bữa ăn</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => router.push('/(tabs)/activity')}
            style={styles.quickActionItem}>
            <View style={[styles.quickActionIconCircle, { backgroundColor: Colors.activityLight }]}>
              <Ionicons name="fitness-outline" size={18} color={Colors.activity} />
            </View>
            <Text style={styles.quickActionLabel}>+ Vận động</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => router.push('/sleep')}
            style={styles.quickActionItem}>
            <View style={[styles.quickActionIconCircle, { backgroundColor: Colors.sleepLight }]}>
              <Ionicons name="moon-outline" size={18} color={Colors.sleep} />
            </View>
            <Text style={styles.quickActionLabel}>+ Giấc ngủ</Text>
          </TouchableOpacity>
        </View>

        {/* AI Insight Smart Banner */}
        {!nutrition && (
          <View style={styles.reminderCard}>
            <Text style={styles.reminderTitle}>
              {nutritionRequestedDate === today && nutritionError
                ? nutritionError : 'Đang tải nhật ký dinh dưỡng hôm nay…'}
            </Text>
            {nutritionRequestedDate === today && nutritionError && (
              <Button size="sm" title="Thử lại" onPress={onRefresh} />
            )}
          </View>
        )}
        {nutrition && activityReady && <>
        <AiInsightBanner
          onAskAi={() => router.push('/(tabs)/chat')}
          insightText={`Chào ${user.name}! Bạn đã đạt ${stepProgressPct}% số bước hôm nay và còn lại ${nutrition.targetCalories - nutrition.consumedCalories + nutrition.burnedCalories} kcal. Bạn có muốn xem gợi ý bữa tối giàu đạm không?`}
        />

        {/* Main Calorie & Macro Showcase Card */}
        <CalorieRingCard
          consumedCalories={nutrition.consumedCalories}
          targetCalories={nutrition.targetCalories}
          burnedCalories={nutrition.burnedCalories}
          proteinCurrentG={nutrition.proteinCurrentG}
          proteinTargetG={isGuest ? legacyNutrition.proteinTargetG : undefined}
          carbsCurrentG={nutrition.carbsCurrentG}
          carbsTargetG={isGuest ? legacyNutrition.carbsTargetG : undefined}
          fatCurrentG={nutrition.fatCurrentG}
          fatTargetG={isGuest ? legacyNutrition.fatTargetG : undefined}
          onPressDetails={() => router.push('/(tabs)/nutrition')}
        />
        </>}

        {/* Key Health Metrics Grid (4 thẻ) */}
        {activityReady ? <View style={styles.metricsGrid}>
          <StatCard
            title="Bước chân"
            value={activity.steps.toLocaleString()}
            unit="bước"
            target={`Mục tiêu: ${activity.stepTarget.toLocaleString()}`}
            icon={<Ionicons name="footsteps" size={20} color={Colors.primary} />}
            iconBgColor={Colors.secondary}
            accentColor={Colors.primary}
            progress={stepProgressPct}
            trend={`${stepProgressPct}%`}
            onPress={() => router.push('/(tabs)/activity')}
          />

          <StatCard
            title="Vận động"
            value={activity.activeMinutes}
            unit="phút"
            target={isGuest ? `Mục tiêu: ${activity.activeTargetMinutes} phút`
              : `${todayActivity?.summary.caloriesBurned ?? 0} kcal · ${(todayActivity?.summary.totalDistanceKm ?? 0).toLocaleString('vi-VN')} km`}
            icon={<Ionicons name="flame" size={20} color={Colors.activity} />}
            iconBgColor={Colors.activityLight}
            accentColor={Colors.activity}
            progress={isGuest ? activeMinutesProgressPct : undefined}
            trend={isGuest ? `${activeMinutesProgressPct}%` : undefined}
            onPress={() => router.push('/(tabs)/activity')}
          />
        </View> : (
          <View style={styles.reminderCard}>
            <Text style={styles.reminderTitle}>
              {activityError && !activityLoading ? activityError : 'Đang tải hoạt động hôm nay…'}
            </Text>
            {activityError && !activityLoading && (
              <Button size="sm" title="Thử lại" onPress={() => { void refreshDailyActivity(today); }} />
            )}
          </View>
        )}

        <View style={styles.metricsGrid}>
          <StatCard
            title="Giấc ngủ"
            value={isGuest ? sleepHours : todaySleepSummary
              ? todaySleepSummary.totalSleepHours.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) : '—'}
            unit={isGuest || todaySleepSummary ? 'giờ' : undefined}
            target={isGuest ? `Mục tiêu: ${sleep.targetHours}h` : todaySleepSummary
              ? todaySleepSummary.recordsCount ? 'Tổng thời gian ngủ hôm nay' : 'Chưa có nhật ký hôm nay'
              : todaySleepError ? 'Không thể tải · Chạm để mở nhật ký' : 'Đang tải nhật ký'}
            icon={<Ionicons name="moon" size={20} color={Colors.sleep} />}
            iconBgColor={Colors.sleepLight}
            accentColor={Colors.sleep}
            progress={isGuest ? sleepProgressPct : undefined}
            trend={isGuest ? sleep.quality === 'good' ? 'Ngủ tốt' : 'Bình thường' : undefined}
            onPress={() => router.push('/sleep')}
          />

          {nutrition && <StatCard
            title="Nước uống"
            value={isGuest ? (nutrition.waterConsumedMl / 1000).toFixed(1) :
              Math.min(nutrition.waterConsumedMl, nutrition.waterTargetMl)}
            unit={isGuest ? 'L' : 'ml'}
            target={`Mục tiêu: ${isGuest
              ? `${(nutrition.waterTargetMl / 1000).toFixed(1)} L`
              : formatNutritionWater(nutrition.waterTargetMl)}`}
            icon={<Ionicons name="water" size={20} color={Colors.water} />}
            iconBgColor={Colors.waterLight}
            accentColor={Colors.water}
            progress={waterProgressPct}
            trend={`${waterProgressPct}%`}
            onPress={() => router.push('/(tabs)/nutrition')}
          />}
        </View>

        {/* Smart Reminders Section */}
        <View style={[styles.reminderCard, Shadows.subtle]}>
          <View style={styles.reminderTop}>
            <View style={styles.reminderIconWrapper}>
              <Ionicons name="notifications-outline" size={18} color={Colors.primary} />
            </View>
            <View style={styles.reminderTextWrap}>
              <Text style={styles.reminderTitle}>Nhắc nhở thông minh</Text>
              <Text style={styles.reminderDesc}>
                Đã 2 tiếng bạn chưa đứng dậy vận động nhẹ. Hãy vươn vai và uống 1 ly nước 200ml nhé!
              </Text>
            </View>
          </View>
        </View>

        {/* Meals Section with Checkbox interactions */}
        <SectionHeader
          title="Bữa ăn hôm nay"
          subtitle={daily ? `${daily.meals.filter((meal) => meal.completed).length}/${daily.meals.length} bữa đã hoàn thành`
            : 'Chạm nút tick tròn để xác nhận bữa ăn'}
          actionLabel="Tất cả bữa ăn"
          onAction={() => router.push('/(tabs)/nutrition')}
        />

        {mealError && <Text style={styles.reminderDesc}>{mealError}</Text>}
        {nutrition?.meals.map((meal) => (
          <MealItemCard
            key={meal.id}
            meal={meal}
            onToggleCompleted={isGuest ? toggleMealCompleted : () => {
              void handleMealToggle(meal.id, meal.completed);
            }}
            onPressDetails={() => router.push('/(tabs)/nutrition')}
          />
        ))}

        {/* Workouts Section */}
        <SectionHeader
          title="Hoạt động thể thao"
          subtitle="Các buổi tập đã ghi nhận"
          actionLabel="+ Thêm bài tập"
          onAction={() => router.push('/(tabs)/activity')}
        />

        {todayActivity && workouts.length === 0 && (
          <Text style={styles.reminderDesc}>Chưa có bài tập hôm nay.</Text>
        )}
        {workouts.map((workout) => (
          <WorkoutItemCard key={workout.id} workout={workout} />
        ))}

        <View style={styles.bottomSpacer} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xxl,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.md,
    paddingTop: Spacing.xs,
  },
  greetingCol: {
    flex: 1,
    paddingRight: Spacing.sm,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  userNameText: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  goalTagRow: {
    marginTop: 6,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.xl,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.subtle,
  },
  guestAuthCta: {
    marginBottom: Spacing.md,
  },
  quickActionBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  quickActionItem: {
    alignItems: 'center',
    flex: 1,
  },
  quickActionIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  quickActionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  reminderCard: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.secondaryDark,
    marginBottom: Spacing.md,
  },
  reminderTop: {
    flexDirection: 'row',
    gap: Spacing.sm + 2,
  },
  reminderIconWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderTextWrap: {
    flex: 1,
  },
  reminderTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primaryDark,
    marginBottom: 2,
  },
  reminderDesc: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  bottomSpacer: {
    height: Spacing.xxxl,
  },
});
