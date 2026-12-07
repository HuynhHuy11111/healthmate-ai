import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { useHealthData } from '@/hooks/useHealthData';
import { useAuth } from '@/context/AuthContext';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { MealItemCard } from '@/components/health/MealItemCard';
import { WaterQuickCard } from '@/components/health/WaterQuickCard';
import { CalorieRingCard } from '@/components/health/CalorieRingCard';
import { WaterIntakeCard } from '@/components/health/WaterIntakeCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { MealEditor, type MealDraft } from '@/components/health/MealEditor';
import { ApiError } from '@/services/apiClient';
import { mockFoodDatabase } from '@/data/mockNutrition';
import type {
  CreateNutritionMealInput, FoodItem, MealType,
  NutritionMeal, ServingMultiplier,
} from '@/types/nutrition';
import { formatNumber, formatGrams } from '@/utils/formatters';
import {
  displayTime, formatNutritionWater,
  nutritionEventTime, nutritionLocalDate, toMealCard,
} from '@/utils/nutritionDisplay';

const daysFilter = [
  { label: 'Hôm nay', value: 'today' },
  { label: 'Hôm qua', value: 'yesterday' },
  { label: '2 ngày trước', value: '2days_ago' },
] as const;

const multipliers = [0.5, 1, 1.5, 2] as const;

const dateForTab = (offset: number): string => {
  const date = new Date();
  date.setDate(date.getDate() - offset);
  return nutritionLocalDate(date);
};
const makeEntryId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function NutritionScreen() {
  const { status, authUser } = useAuth();
  if (status === 'guest') return <NutritionContent key="guest" accountId={null} />;
  if (status !== 'authenticated' || !authUser) return null;
  return <NutritionContent key={authUser.id} accountId={authUser.id} />;
}

function NutritionContent({ accountId }: { accountId: string | null }) {
  const {
    nutrition: demoNutrition,
    addWater,
    setWaterConsumed,
    toggleMealCompleted,
    addFoodToMeal,
    healthProfile, nutritionDaily, nutritionLoading, nutritionError, nutritionHasLoaded,
    nutritionLoadedDate, nutritionLoadedUserId, nutritionRequestedDate, refreshDailyNutrition,
    createNutritionMeal, updateNutritionMeal, deleteNutritionMeal,
    ensureDailyNutrition, deleteNutritionWaterLog,
  } = useHealthData();

  const [selectedDay, setSelectedDay] = useState<'today' | 'yesterday' | '2days_ago'>(() =>
    daysFilter.find((_, index) => dateForTab(index) === nutritionRequestedDate)?.value ?? 'today');
  const [modalVisible, setModalVisible] = useState(false);
  const [targetMealType, setTargetMealType] = useState<MealType>('breakfast');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [servingMultiplier, setServingMultiplier] = useState<ServingMultiplier>(1);
  const [selectedDate, setSelectedDate] = useState(() => nutritionRequestedDate ?? dateForTab(0));
  const [editingMeal, setEditingMeal] = useState<NutritionMeal | null>(null);
  const [busy, setBusy] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [pendingMeal, setPendingMeal] = useState<{ input: CreateNutritionMealInput; date: string } | null>(null);
  const versionRef = useRef(0);
  useLayoutEffect(() => () => { versionRef.current += 1; }, []);
  useFocusEffect(React.useCallback(() => {
    if (accountId) ensureDailyNutrition(selectedDate);
  }, [accountId, ensureDailyNutrition, selectedDate]));

  const daily = accountId && nutritionHasLoaded && nutritionLoadedUserId === accountId &&
    nutritionLoadedDate === selectedDate ? nutritionDaily : null;
  const summary = daily?.summary;
  const waterLogs = [...(daily?.waterLogs ?? [])].sort(
    (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || b.id.localeCompare(a.id),
  );
  const nutrition = accountId ? {
    consumedCalories: summary?.caloriesConsumed ?? 0,
    targetCalories: healthProfile?.dailyCalorieTarget ?? 0,
    proteinCurrentG: summary?.proteinG ?? 0,
    carbsCurrentG: summary?.carbsG ?? 0,
    fatCurrentG: summary?.fatG ?? 0,
    waterConsumedMl: summary?.waterConsumedMl ?? 0,
    waterTargetMl: healthProfile?.dailyWaterTargetMl ?? 0,
    proteinTargetG: 0,
    carbsTargetG: 0,
    fatTargetG: 0,
    meals: daily?.meals.map(toMealCard) ?? [],
  } : demoNutrition;

  const runMutation = async (action: () => Promise<unknown>, onSuccess?: () => void, onFailure?: (error: unknown) => void) => {
    if (busyRef.current) return;
    const version = versionRef.current;
    busyRef.current = true;
    setBusy(true);
    setMutationError(null);
    try {
      const result = await action();
      if (result && version === versionRef.current) onSuccess?.();
    } catch (error) {
      if (version === versionRef.current) {
        onFailure?.(error);
        setMutationError('Không thể lưu thay đổi. Vui lòng thử lại.');
      }
    } finally {
      if (version === versionRef.current) {
        busyRef.current = false;
        setBusy(false);
      }
    }
  };

  // Tính tỷ lệ macro
  const proteinPct = accountId ? 0 : Math.round((nutrition.proteinCurrentG / nutrition.proteinTargetG) * 100);
  const carbsPct = accountId ? 0 : Math.round((nutrition.carbsCurrentG / nutrition.carbsTargetG) * 100);
  const fatPct = accountId ? 0 : Math.round((nutrition.fatCurrentG / nutrition.fatTargetG) * 100);

  // Lọc món ăn từ database mẫu
  const filteredFoods = mockFoodDatabase.filter((f) =>
    f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (f.category && f.category.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const handleOpenAddModal = (mealType: MealType = 'lunch', meal?: NutritionMeal) => {
    if (busyRef.current) return;
    setEditingMeal(meal ?? null);
    setMutationError(null);
    setTargetMealType(meal?.type ?? mealType);
    setSelectedFood(null);
    setServingMultiplier(1.0);
    setSearchQuery('');
    setModalVisible(true);
  };

  const saveMeal = (draft: MealDraft) => {
    if (busyRef.current) return;
    if (editingMeal) {
      void runMutation(() => updateNutritionMeal(editingMeal.id, draft), () => setModalVisible(false));
      return;
    }
    const input = pendingMeal?.input ?? {
      ...draft, ...nutritionEventTime(selectedDate), completed: true,
      clientRequestId: `meal-${makeEntryId()}`,
    };
    if (!pendingMeal) setPendingMeal({ input, date: selectedDate });
    void runMutation(() => createNutritionMeal(input), () => {
      setPendingMeal(null);
      setModalVisible(false);
    }, (error) => {
      if (error instanceof ApiError && (error.status === 400 || error.status === 409)) setPendingMeal(null);
    });
  };

  const handleConfirmAddFood = () => {
    if (!selectedFood) return;
    addFoodToMeal(targetMealType, selectedFood, servingMultiplier);
    setModalVisible(false);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.headerSubtitle}>Kế hoạch ăn uống & Calories</Text>
            <Text style={styles.headerTitle}>Dinh dưỡng hàng ngày</Text>
          </View>

          <Button
            title="+ Món ăn"
            onPress={() => handleOpenAddModal('lunch')}
            size="sm"
            variant="primary"
            disabled={Boolean(accountId && (!daily || busy))}
            icon={<Ionicons name="add" size={16} color="#FFFFFF" />}
          />
        </View>

        {/* Date Filter Bar */}
        <View style={styles.dayFilterRow}>
          {daysFilter.map((tab, index) => {
            const isSelected = selectedDay === tab.value;
            return (
              <TouchableOpacity
                key={tab.value}
                activeOpacity={0.75}
                disabled={busy}
                onPress={() => {
                  if (busyRef.current) return;
                  setSelectedDay(tab.value);
                  if (accountId) {
                    setMutationError(null);
                    const nextDate = dateForTab(index);
                    setSelectedDate(nextDate);
                    if (nextDate !== selectedDate || nutritionRequestedDate !== nextDate) {
                      ensureDailyNutrition(nextDate);
                    }
                  }
                }}
                style={[
                  styles.dayFilterBtn,
                  isSelected && styles.dayFilterBtnActive,
                ]}>
                <Text
                  style={[
                    styles.dayFilterText,
                    isSelected && styles.dayFilterTextActive,
                  ]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {accountId && !daily && (
          <View style={[styles.summaryCard, Shadows.card]}>
            {nutritionRequestedDate === selectedDate && nutritionError && !nutritionLoading ? (
              <>
                <Text style={styles.summaryTitle}>{nutritionError}</Text>
                <Button title="Thử lại" onPress={() => { void refreshDailyNutrition(selectedDate); }} />
              </>
            ) : (
              <ActivityIndicator accessibilityLabel="Đang tải nhật ký dinh dưỡng" color={Colors.primary} />
            )}
          </View>
        )}
        {accountId && mutationError && !modalVisible && (
          <Text style={styles.summaryTitle}>{mutationError}</Text>
        )}
        {accountId && daily && healthProfile && (
          <CalorieRingCard
            title={selectedDate === nutritionLocalDate() ? 'Năng lượng hôm nay' : 'Năng lượng trong ngày'}
            consumedCalories={daily.summary.caloriesConsumed}
            targetCalories={healthProfile.dailyCalorieTarget}
            burnedCalories={selectedDate === nutritionLocalDate() ? demoNutrition.burnedCalories : 0}
            proteinCurrentG={daily.summary.proteinG}
            carbsCurrentG={daily.summary.carbsG}
            fatCurrentG={daily.summary.fatG}
          />
        )}
        {!accountId && (
        <View style={[styles.summaryCard, Shadows.card]}>
          <View style={styles.summaryTopRow}>
            <View>
              <Text style={styles.summaryTitle}>Năng lượng đã nạp</Text>
              <Text style={styles.calBigNumber}>
                {formatNumber(nutrition.consumedCalories)}
                <Text style={styles.calUnit}> / {formatNumber(nutrition.targetCalories)} kcal</Text>
              </Text>
            </View>

            <View style={styles.remainingBadge}>
              <Text style={styles.remainingBadgeVal}>
                {formatNumber(Math.max(0, nutrition.targetCalories - nutrition.consumedCalories))}
              </Text>
              <Text style={styles.remainingBadgeLbl}>kcal còn lại</Text>
            </View>
          </View>

          <Text style={styles.macroHeading}>
            Cân bằng các nhóm chất (Macros):
          </Text>
          <View style={styles.macroRow}>
            {/* Protein */}
            <View style={styles.macroBox}>
              <View style={[styles.macroDot, { backgroundColor: '#E67E22' }]} />
              <Text style={styles.macroLabel}>Chất đạm (P)</Text>
              <Text style={styles.macroVal}>{formatGrams(nutrition.proteinCurrentG)}</Text>
              {!accountId && <><Text style={styles.macroTarget}>/{nutrition.proteinTargetG}g</Text>
                <ProgressBar progress={proteinPct} color="#E67E22" height={4} style={styles.macroBar} /></>}
            </View>

            {/* Carbs */}
            <View style={styles.macroBox}>
              <View style={[styles.macroDot, { backgroundColor: '#3498DB' }]} />
              <Text style={styles.macroLabel}>Tinh bột (C)</Text>
              <Text style={styles.macroVal}>{formatGrams(nutrition.carbsCurrentG)}</Text>
              {!accountId && <><Text style={styles.macroTarget}>/{nutrition.carbsTargetG}g</Text>
                <ProgressBar progress={carbsPct} color="#3498DB" height={4} style={styles.macroBar} /></>}
            </View>

            {/* Fat */}
            <View style={styles.macroBox}>
              <View style={[styles.macroDot, { backgroundColor: '#9B59B6' }]} />
              <Text style={styles.macroLabel}>Chất béo (F)</Text>
              <Text style={styles.macroVal}>{formatGrams(nutrition.fatCurrentG)}</Text>
              {!accountId && <><Text style={styles.macroTarget}>/{nutrition.fatTargetG}g</Text>
                <ProgressBar progress={fatPct} color="#9B59B6" height={4} style={styles.macroBar} /></>}
            </View>
          </View>
        </View>
        )}

        {/* Water Tracker Card */}
        {accountId && <WaterIntakeCard date={selectedDate}
          consumedMl={daily?.summary.waterConsumedMl ?? null}
          targetMl={healthProfile?.dailyWaterTargetMl ?? 0} disabled={busy} />}
        {(!accountId || daily) && <>
        {accountId ? (
          <View style={[styles.summaryCard, Shadows.card]}>
            <Text style={styles.summaryTitle}>Lịch sử uống nước</Text>
            {waterLogs.length === 0 && <Text style={styles.waterLogTime}>Chưa ghi lần uống nào.</Text>}
            {waterLogs.map((log) => (
              <View key={log.id} style={styles.waterLogRow}>
                <View style={styles.waterLogDetails}>
                  <Text style={styles.summaryTitle}>{formatNutritionWater(log.amountMl)}</Text>
                  <Text style={styles.waterLogTime}>{displayTime(log.occurredAt)}</Text>
                </View>
                <Button title="Xóa" size="sm" variant="outline" disabled={busy}
                  onPress={() => { void runMutation(() => deleteNutritionWaterLog(log.id)); }} />
              </View>
            ))}
          </View>
        ) : <WaterQuickCard
          consumedMl={nutrition.waterConsumedMl}
          targetMl={nutrition.waterTargetMl}
          onAddWater={addWater}
          onSetWater={setWaterConsumed}
        />}

        {/* Meals breakdown list */}
        <SectionHeader
          title="Nhật ký bữa ăn"
          subtitle={daily ? `${daily.meals.filter((meal) => meal.completed).length}/${daily.meals.length} bữa đã hoàn thành`
            : 'Chạm tick tròn để xác nhận hoặc thêm món mới'}
        />

        {accountId && nutrition.meals.length === 0 && (
          <EmptyState title="Chưa có bữa ăn" description="Chọn + Món ăn để ghi bữa đầu tiên."
            icon={<Ionicons name="restaurant-outline" size={28} color={Colors.primary} />} />
        )}
        {nutrition.meals.map((meal) => (
          <View key={meal.id} style={styles.mealWrapper}>
            <MealItemCard
              meal={meal}
              onToggleCompleted={accountId
                ? () => { void runMutation(() => updateNutritionMeal(meal.id, { completed: !meal.completed })); }
                : toggleMealCompleted}
            />
            {accountId ? (
              <View style={styles.summaryTopRow}>
                <Button title="Sửa bữa" size="sm" variant="outline" disabled={busy}
                  onPress={() => {
                    const record = daily?.meals.find((entry) => entry.id === meal.id);
                    if (record) handleOpenAddModal(meal.type, record);
                  }} />
                <Button title="Xóa bữa" size="sm" variant="outline" disabled={busy}
                  onPress={() => Alert.alert('Xóa bữa ăn?', meal.title, [
                    { text: 'Hủy', style: 'cancel' },
                    { text: 'Xóa', style: 'destructive',
                      onPress: () => { void runMutation(() => deleteNutritionMeal(meal.id)); } },
                  ])} />
              </View>
            ) : (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => handleOpenAddModal(meal.type)}
              style={styles.addFoodMiniBtn}>
              <Ionicons name="add-circle-outline" size={16} color={Colors.primary} />
              <Text style={styles.addFoodMiniText}>Thêm món vào {meal.title.toLowerCase()}</Text>
            </TouchableOpacity>
            )}
          </View>
        ))}
        </>}

        <View style={styles.bottomSpacer} />
      </ScrollView>

      {accountId && modalVisible && <MealEditor meal={editingMeal} defaultType={targetMealType}
        pending={editingMeal ? undefined : pendingMeal?.input}
        date={editingMeal?.localDate ?? pendingMeal?.date ?? selectedDate}
        busy={busy} retry={!editingMeal && !!pendingMeal} error={mutationError} save={saveMeal}
        close={() => { if (!busyRef.current) setModalVisible(false); }} />}

      {/* Guest food picker */}
      {!accountId && (
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => { if (!busyRef.current) setModalVisible(false); }}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>{editingMeal ? 'Sửa bữa ăn' : 'Thêm món ăn'}</Text>
                <Text style={styles.modalSubtitle}>
                  Thêm vào:{' '}
                  {targetMealType === 'breakfast'
                    ? 'Bữa sáng'
                    : targetMealType === 'lunch'
                    ? 'Bữa trưa'
                    : targetMealType === 'dinner'
                    ? 'Bữa tối'
                    : 'Bữa phụ'}
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.7}
                disabled={busy}
                onPress={() => setModalVisible(false)}
                style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color={Colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {/* Meal Type Selector Buttons */}
            <View style={styles.mealTypeTabRow}>
              {(['breakfast', 'lunch', 'snack', 'dinner'] as MealType[]).map((type) => (
                <TouchableOpacity
                  key={type}
                  disabled={busy}
                  activeOpacity={0.7}
                  onPress={() => setTargetMealType(type)}
                  style={[
                    styles.mealTypeTab,
                    targetMealType === type && styles.mealTypeTabActive,
                  ]}>
                  <Text
                    style={[
                      styles.mealTypeTabText,
                      targetMealType === type && styles.mealTypeTabTextActive,
                    ]}>
                    {type === 'breakfast'
                      ? 'Sáng'
                      : type === 'lunch'
                      ? 'Trưa'
                      : type === 'snack'
                      ? 'Xế'
                      : 'Tối'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Search Input */}
            <View style={styles.searchWrap}>
              <Ionicons name="search-outline" size={18} color={Colors.textSecondary} />
              <TextInput
                placeholder="Tìm món ăn (Phở bò, ức gà, cá hồi...)"
                placeholderTextColor={Colors.textTertiary}
                value={searchQuery}
                editable={!busy}
                onChangeText={setSearchQuery}
                style={styles.searchInput}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={16} color={Colors.textTertiary} />
                </TouchableOpacity>
              )}
            </View>

            {/* Serving Size Multiplier Selector */}
            {selectedFood && (
              <View style={styles.servingSection}>
                <Text style={styles.servingLabel}>Khẩu phần ăn:</Text>
                <View style={styles.multiplierRow}>
                  {multipliers.map((val) => (
                    <TouchableOpacity
                      key={val}
                      disabled={busy}
                      onPress={() => setServingMultiplier(val)}
                      style={[
                        styles.multiplierBtn,
                        servingMultiplier === val && styles.multiplierBtnActive,
                      ]}>
                      <Text
                        style={[
                          styles.multiplierText,
                          servingMultiplier === val && styles.multiplierTextActive,
                        ]}>
                        {val}x
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.adjustedNutritionText}>
                  {Math.round(selectedFood.calories * servingMultiplier)} kcal • P:{' '}
                  {Math.round(selectedFood.proteinG * servingMultiplier)}g • C:{' '}
                  {Math.round(selectedFood.carbsG * servingMultiplier)}g • F:{' '}
                  {Math.round(selectedFood.fatG * servingMultiplier)}g
                </Text>
              </View>
            )}

            {/* Foods List */}
            {filteredFoods.length > 0 ? (
              <ScrollView style={styles.foodListScroll} showsVerticalScrollIndicator={false}>
                {filteredFoods.map((item) => {
                  const isSelected = selectedFood?.id === item.id;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      activeOpacity={0.8}
                      disabled={busy}
                      onPress={() => setSelectedFood(editingMeal && isSelected ? null : item)}
                      style={[
                        styles.foodCard,
                        isSelected && styles.foodCardSelected,
                      ]}>
                      <View style={styles.foodCardLeft}>
                        <Text style={styles.foodCardName}>{item.name}</Text>
                        <Text style={styles.foodCardServing}>
                          {item.servingSize} • {item.category}
                        </Text>
                        <Text style={styles.foodCardMacro}>
                          P: {item.proteinG}g | C: {item.carbsG}g | F: {item.fatG}g
                        </Text>
                      </View>

                      <View style={styles.foodCardRight}>
                        <Text style={styles.foodCardCalories}>{item.calories}</Text>
                        <Text style={styles.foodCardCalUnit}>kcal</Text>
                        {isSelected && (
                          <Ionicons
                            name="checkmark-circle"
                            size={18}
                            color={Colors.primary}
                            style={styles.selectedIcon}
                          />
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : (
              <EmptyState
                icon={<Ionicons name="search" size={28} color={Colors.primary} />}
                title="Không tìm thấy món"
                description={`Không có món ăn nào khớp với từ khóa "${searchQuery}". Hãy thử tìm kiếm món khác.`}
                style={styles.emptyWrap}
              />
            )}

            {/* Modal Bottom Confirm Button */}
            <View style={styles.modalFooter}>
              {mutationError && <Text style={styles.summaryTitle}>{mutationError}</Text>}
              <Button
                title={
                  editingMeal ? 'Lưu thay đổi' : selectedFood
                    ? `Thêm "${selectedFood.name}" (${Math.round(selectedFood.calories * servingMultiplier)} kcal)`
                    : 'Hãy chọn một món ăn phía trên'
                }
                onPress={handleConfirmAddFood}
                disabled={!selectedFood && !editingMeal}
                loading={busy}
                variant="primary"
                size="lg"
                fullWidth
              />
            </View>
          </View>
        </View>
      </Modal>)}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  waterLogRow: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.sm,
  },
  waterLogDetails: { flex: 1 },
  waterLogTime: { color: Colors.textSecondary },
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  dayFilterRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: 4,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  dayFilterBtn: {
    flex: 1,
    paddingVertical: 6,
    alignItems: 'center',
    borderRadius: BorderRadius.lg,
  },
  dayFilterBtnActive: {
    backgroundColor: Colors.secondary,
  },
  dayFilterText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  dayFilterTextActive: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xxl,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  summaryTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  calBigNumber: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  calUnit: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  remainingBadge: {
    backgroundColor: '#FEF5EE',
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
  },
  remainingBadgeVal: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.warning,
  },
  remainingBadgeLbl: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.warning,
  },
  macroHeading: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  macroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  macroBox: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.lg,
    padding: Spacing.sm + 2,
    alignItems: 'center',
  },
  macroDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginBottom: 4,
  },
  macroLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  macroVal: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  macroTarget: {
    fontSize: 10,
    color: Colors.textTertiary,
    marginBottom: 6,
  },
  macroBar: {
    width: '100%',
  },
  mealWrapper: {
    marginBottom: Spacing.sm,
  },
  addFoodMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    marginTop: -Spacing.xs,
    marginBottom: Spacing.xs,
  },
  addFoodMiniText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
  },
  bottomSpacer: {
    height: Spacing.xxxl,
  },

  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: BorderRadius.xxl,
    borderTopRightRadius: BorderRadius.xxl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xl,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  modalSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mealTypeTabRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: Spacing.md,
  },
  mealTypeTab: {
    flex: 1,
    paddingVertical: 6,
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  mealTypeTabActive: {
    backgroundColor: Colors.secondary,
    borderColor: Colors.primary,
  },
  mealTypeTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  mealTypeTabTextActive: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.xl,
    paddingHorizontal: Spacing.md,
    height: 44,
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  servingSection: {
    backgroundColor: Colors.secondary,
    padding: Spacing.sm + 2,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
  },
  servingLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primaryDark,
    marginBottom: 4,
  },
  multiplierRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 4,
  },
  multiplierBtn: {
    flex: 1,
    paddingVertical: 4,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.secondaryDark,
  },
  multiplierBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  multiplierText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primaryDark,
  },
  multiplierTextActive: {
    color: '#FFFFFF',
  },
  adjustedNutritionText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.primaryDark,
    textAlign: 'center',
    marginTop: 2,
  },
  foodListScroll: {
    maxHeight: 280,
  },
  foodCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
    backgroundColor: '#FFFFFF',
  },
  foodCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.secondary,
  },
  foodCardLeft: {
    flex: 1,
    paddingRight: Spacing.sm,
  },
  foodCardName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  foodCardServing: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  foodCardMacro: {
    fontSize: 11,
    color: Colors.textTertiary,
    marginTop: 3,
  },
  foodCardRight: {
    alignItems: 'flex-end',
  },
  foodCardCalories: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.primary,
  },
  foodCardCalUnit: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
  selectedIcon: {
    marginTop: 2,
  },
  emptyWrap: {
    paddingVertical: Spacing.lg,
  },
  modalFooter: {
    marginTop: Spacing.md,
    paddingTop: Spacing.xs,
  },
});
