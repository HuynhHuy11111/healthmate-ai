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
import { SectionHeader } from '@/components/ui/SectionHeader';
import { WorkoutItemCard } from '@/components/health/WorkoutItemCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Button } from '@/components/ui/Button';
import { activityCatalog, activityGroupEstimates, estimateActivityCalories, parseActivityDistance } from '@/data/activityCatalog';
import { ActivityCatalogPicker, initialActivityDraft, type ActivityDraft } from '@/components/health/ActivityCatalogPicker';
import { formatNumber } from '@/utils/formatters';
import { calculateProgressPercent } from '@/utils/calculators';
import { nutritionEventTime, nutritionLocalDate } from '@/utils/nutritionDisplay';
import { useAuth } from '@/context/AuthContext';
import type { ActivityRecord, CreateActivityRecordInput, UpdateDailyStepsInput } from '@/types/activity';

const weekdayLabels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const chartStepFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

export default function ActivityScreen() {
  const { status, authUser } = useAuth();
  if (status === 'guest') return <ActivityContent key="guest" accountId={null} />;
  return status === 'authenticated' && authUser
    ? <ActivityContent key={authUser.id} accountId={authUser.id} /> : null;
}

function ActivityContent({ accountId }: { accountId: string | null }) {
  const {
    activity: demoActivity,
    activeMinutesProgressPct,
    recordWorkout, healthProfile, activityDaily, activityLoading, activityError,
    activityLoadedDate, activityLoadedUserId, activityWeekly, activityWeeklyLoading,
    activityWeeklyError, activityWeeklyLoadedDate, activityWeeklyLoadedUserId,
    refreshDailyActivity, refreshWeeklyActivity, createActivityRecord, updateActivityRecord,
    deleteActivityRecord, updateDailySteps,
  } = useHealthData();

  const today = nutritionLocalDate();
  const [selectedDate, setSelectedDate] = useState(today);
  const [modalVisible, setModalVisible] = useState(false);
  const [draft, setDraft] = useState(initialActivityDraft);
  const [durationInput, setDurationInput] = useState<string>('30');
  const [editing, setEditing] = useState<ActivityRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCalories, setEditCalories] = useState('');
  const [editDate, setEditDate] = useState(today);
  const [distanceInput, setDistanceInput] = useState('');
  const [stepsInput, setStepsInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stepNotice, setStepNotice] = useState<string | null>(null);
  const lock = useRef(false);
  const version = useRef(0);
  const [pendingActivity, setPendingActivity] = useState<{ date: string; input: CreateActivityRecordInput } | null>(null);
  const pendingSteps = useRef<UpdateDailyStepsInput | null>(null);
  useLayoutEffect(() => () => { version.current += 1; }, []);

  useFocusEffect(React.useCallback(() => {
    if (accountId) void refreshDailyActivity(selectedDate);
  }, [accountId, refreshDailyActivity, selectedDate]));
  useFocusEffect(React.useCallback(() => {
    if (accountId) void refreshWeeklyActivity(today);
  }, [accountId, refreshWeeklyActivity, today]));

  const daily = accountId && activityLoadedUserId === accountId &&
    activityLoadedDate === selectedDate ? activityDaily : null;
  const weekly = accountId && activityWeeklyLoadedUserId === accountId &&
    activityWeeklyLoadedDate === today ? activityWeekly : null;
  const activity = accountId ? {
    stepTarget: healthProfile?.dailyStepTarget ?? 0,
    steps: daily?.stepLog?.steps ?? 0,
    caloriesBurned: daily?.summary.caloriesBurned ?? 0,
    activeMinutes: daily?.summary.totalDurationMinutes ?? 0,
    distanceKm: daily?.summary.totalDistanceKm ?? 0,
  } : demoActivity;
  const stepProgressPct = calculateProgressPercent(activity.steps, activity.stepTarget);
  const weeklySteps = accountId ? (weekly?.days ?? []).map((day) => ({
    ...day, date: day.localDate, isToday: day.localDate === today,
    dayName: weekdayLabels[new Date(`${day.localDate}T00:00:00Z`).getUTCDay()],
  })) : demoActivity.weeklySteps;
  const selectedWeeklyDay = weekly?.days.find((day) => day.localDate === selectedDate);
  const workouts = accountId ? [...(daily?.records ?? [])].reverse() : demoActivity.workouts;
  const recentSports = [...new Map(workouts.map((record) => [record.title, record])).values()].slice(0, 5);

  const maxSteps = Math.max(...weeklySteps.map((d) => d.steps), accountId ? 1 : 12000);
  const durationNum = Number(durationInput);
  const sport = activityCatalog.find((item) => item.id === draft.sportId);
  const estimate = draft.custom ? (draft.group ? activityGroupEstimates[draft.group] : undefined) : sport;
  const workoutTitle = draft.custom ? draft.title.trim() : sport?.name;
  const rate = estimate?.rates[draft.intensity];
  const estimatedCalories = estimateActivityCalories(rate, durationNum);
  const pending = pendingActivity;
  const formLocked = busy || !!pending;
  const showDistance = editing
    ? editing.distanceKm !== undefined ||
      activityCatalog.some((item) => item.distance && item.name === editing.title) ||
      /chạy bộ|đi bộ|đạp xe|bơi|running|brisk walk|hiking|cycling|swimming/i.test(editing.title)
    : draft.distance;
  const parsedDistance = parseActivityDistance(showDistance ? distanceInput : '');

  const changeDraft = (next: ActivityDraft) => {
    if (next.sportId !== draft.sportId || next.custom !== draft.custom || !next.distance) setDistanceInput('');
    setDraft(next);
  };

  const runMutation = async <T,>(action: () => Promise<T | null>, onSuccess: (value: T) => void) => {
    if (lock.current) return;
    const generation = version.current;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      if (result !== null && generation === version.current) onSuccess(result);
    } catch {
      if (generation === version.current) setError('Không thể lưu thay đổi. Vui lòng thử lại.');
    } finally {
      if (generation === version.current) {
        lock.current = false;
        setBusy(false);
      }
    }
  };

  const openCreate = () => {
    if (lock.current) return;
    if (editing) setDistanceInput('');
    setEditing(null);
    setError(null);
    setModalVisible(true);
  };

  const openEdit = (record: ActivityRecord) => {
    if (lock.current || pendingActivity) return;
    setEditing(record);
    setEditTitle(record.title);
    setDurationInput(String(record.durationMinutes));
    setEditCalories(String(record.caloriesBurned));
    setEditDate(record.localDate);
    setDistanceInput(record.distanceKm === undefined ? '' : String(record.distanceKm));
    setError(null);
    setModalVisible(true);
  };

  const handleSaveWorkout = () => {
    const previous = pendingActivity;
    const saved = () => {
      setPendingActivity(null);
      setDistanceInput('');
      setModalVisible(false);
    };
    if (accountId && previous) {
      if (selectedDate !== previous.date) {
        setError(`Quay lại ngày ${previous.date} để thử lưu bài tập đang chờ.`);
        return;
      }
      void runMutation(() => createActivityRecord(previous.input), saved);
      return;
    }
    if (!Number.isSafeInteger(durationNum) || durationNum <= 0) return;
    const unchangedDistance = editing !== null && distanceInput.trim() === String(editing.distanceKm ?? '');
    if (!unchangedDistance && parsedDistance === null) {
      setError('Quãng đường phải là số lớn hơn 0 km hoặc để trống.');
      return;
    }
    const distanceKm = parsedDistance ?? undefined;
    if (accountId) {
      if (editing) {
        const caloriesBurned = Number(editCalories);
        const date = new Date(`${editDate}T00:00:00Z`);
        if (!editTitle.trim() || !editCalories.trim() || !Number.isFinite(caloriesBurned) ||
          caloriesBurned < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(editDate) ||
          !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== editDate) {
          setError('Nhập tên bài tập, calo không âm và ngày hợp lệ (YYYY-MM-DD).');
          return;
        }
        const event = editDate !== editing.localDate ? nutritionEventTime(editDate) : null;
        void runMutation(() => updateActivityRecord(editing.id, {
          title: editTitle.trim(), durationMinutes: durationNum, caloriesBurned,
          calorieSource: caloriesBurned === editing.caloriesBurned ? editing.calorieSource : 'manual',
          ...(!unchangedDistance && showDistance ? { distanceKm: distanceKm ?? null } : {}),
          ...(event ? { startedAt: event.occurredAt, timeZone: event.timeZone } : {}),
        }), saved);
        return;
      }

      if (!workoutTitle || !estimate || estimatedCalories === null) return;
      const event = nutritionEventTime(selectedDate);
      const input: CreateActivityRecordInput = {
        title: workoutTitle, category: estimate.category, durationMinutes: durationNum,
        startedAt: event.occurredAt, timeZone: event.timeZone, caloriesBurned: estimatedCalories,
        calorieSource: 'estimated', clientRequestId: `activity-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        ...(distanceKm === undefined ? {} : { distanceKm }),
      };
      setPendingActivity({ date: selectedDate, input });
      void runMutation(() => createActivityRecord(input), saved);
      return;
    }
    if (!workoutTitle || !estimate || estimatedCalories === null) return;
    recordWorkout(estimate.category, workoutTitle, durationNum, estimatedCalories, distanceKm);
    saved();
  };

  const saveSteps = () => {
    if (!daily || selectedDate !== today || lock.current) return;
    const steps = Number(stepsInput);
    if (!/^\d+$/.test(stepsInput) || !Number.isSafeInteger(steps)) {
      setError('Nhập tổng số bước là số nguyên không âm.');
      return;
    }
    const previous = pendingSteps.current;
    const event = nutritionEventTime(selectedDate);
    const input: UpdateDailyStepsInput = previous?.steps === steps && previous.localDate === selectedDate
      ? previous : { steps, localDate: selectedDate, timeZone: event.timeZone,
        observedAt: event.occurredAt, source: 'manual' };
    pendingSteps.current = input;
    setStepNotice(null);
    void runMutation(() => updateDailySteps(input), (result) => {
      pendingSteps.current = null;
      setStepsInput('');
      setStepNotice(result.applied ? null : 'Lần này đã được ghi nhận hoặc đã có số bước mới hơn.');
    });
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
            <Text style={styles.headerSubtitle}>Vận động & Đốt cháy năng lượng</Text>
            <Text style={styles.headerTitle}>Hoạt động thể chất</Text>
          </View>

          <Button
            title="+ Bài tập"
            onPress={() => openCreate()}
            disabled={!!accountId && (!daily || busy)}
            size="sm"
            variant="primary"
            icon={<Ionicons name="add" size={16} color="#FFFFFF" />}
          />
        </View>

        {/* Step Progress Main Card */}
        {accountId && (
          <Text style={styles.fieldLabel}>Ngày {selectedDate} · Chọn ngày trong biểu đồ</Text>
        )}
        {accountId && !daily ? (
          <View style={[styles.mainCard, Shadows.card]}>
            {activityError && !activityLoading ? <>
              <Text style={styles.fieldLabel}>{activityError}</Text>
              <Button title="Thử lại" size="sm" onPress={() => { void refreshDailyActivity(selectedDate); }} />
            </> : <ActivityIndicator color={Colors.primary} />}
          </View>
        ) : <View style={[styles.mainCard, Shadows.card]}>
          <View style={styles.cardHeader}>
            <View style={styles.iconCircle}>
              <Ionicons name="footsteps" size={20} color={Colors.primary} />
            </View>
            <View style={styles.targetBadge}>
              <Text style={styles.targetBadgeText}>
                Mục tiêu: {formatNumber(activity.stepTarget)} bước
              </Text>
            </View>
          </View>

          <View style={styles.stepNumberRow}>
            <Text style={styles.stepBigNumber}>{formatNumber(activity.steps)}</Text>
            <Text style={styles.stepUnit}>bước ({stepProgressPct}%)</Text>
          </View>

          <ProgressBar
            progress={stepProgressPct}
            color={Colors.primary}
            height={10}
            style={styles.stepBar}
          />

          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Ionicons name="flame-outline" size={16} color={Colors.calories} />
              <Text style={styles.statValue}>{formatNumber(activity.caloriesBurned)} kcal</Text>
              <Text style={styles.statLabel}>Đốt cháy</Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statItem}>
              <Ionicons name="time-outline" size={16} color={Colors.primary} />
              <Text style={styles.statValue}>{activity.activeMinutes} phút</Text>
              <Text style={styles.statLabel}>{accountId ? 'Vận động' : `Vận động (${activeMinutesProgressPct}%)`}</Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statItem}>
              <Ionicons name="navigate-outline" size={16} color="#3498DB" />
              <Text style={styles.statValue}>{accountId ? activity.distanceKm.toLocaleString('vi-VN') : activity.distanceKm} km</Text>
              <Text style={styles.statLabel}>Quãng đường</Text>
            </View>
          </View>
          {accountId && selectedDate === today && (
            <View style={styles.durationInputRow}>
              <TextInput style={styles.durationInput} keyboardType="number-pad"
                accessibilityLabel="Tổng số bước hôm nay" placeholder="Tổng số bước"
                value={stepsInput} onChangeText={(value) => setStepsInput(value.replace(/[^0-9]/g, ''))}
                editable={!busy} />
              <Button title="Lưu bước" size="sm" disabled={!stepsInput || busy} onPress={saveSteps} />
            </View>
          )}
          {accountId && stepNotice && selectedDate === today && <Text style={styles.fieldLabel}>{stepNotice}</Text>}
        </View>}
        {error && !modalVisible && <Text style={styles.fieldLabel}>{error}</Text>}

        {/* 7-Day Steps Bar Visualizer */}
        <View style={[styles.weeklyCard, Shadows.card]}>
          <View style={styles.weeklyHeader}>
            <Text style={styles.weeklyTitle}>Tiến độ 7 ngày qua</Text>
            <Text style={styles.weeklyAvg}>{accountId
              ? weekly ? `Trung bình: ${formatNumber(Math.round(
                weekly.days.reduce((sum, day) => sum + day.steps, 0) / weekly.days.length,
              ))} bước/ngày` : ''
              : 'Trung bình: 9,800 bước/ngày'}</Text>
          </View>

          {accountId && !weekly ? (
            activityWeeklyError && !activityWeeklyLoading ? <>
              <Text style={styles.fieldLabel}>{activityWeeklyError}</Text>
              <Button title="Thử lại" size="sm" onPress={() => { void refreshWeeklyActivity(today); }} />
            </> : <ActivityIndicator color={Colors.primary} />
          ) : <>
            <View style={styles.chartContainer}>
              {weeklySteps.map((item) => {
                const heightPct = item.steps / maxSteps * 100;
                const isSelected = !!accountId && item.date === selectedDate;
                const stepLabel = accountId
                  ? item.steps >= 1000 ? `${chartStepFormatter.format(item.steps / 1000)}k` : String(item.steps)
                  : `${Math.round(item.steps / 1000)}k`;
                return (
                  <TouchableOpacity key={item.date} style={styles.chartBarCol}
                    accessibilityLabel={`Xem hoạt động ngày ${item.date}, ${item.steps} bước`}
                    accessibilityRole={accountId ? 'button' : undefined}
                    accessibilityState={accountId ? { selected: isSelected, disabled: busy } : undefined}
                    disabled={!accountId || busy}
                    onPress={() => {
                      if (!lock.current) { setError(null); setStepsInput(''); setSelectedDate(item.date); }
                    }}>
                    <Text numberOfLines={1} adjustsFontSizeToFit
                      style={[styles.stepBarNumber, item.isToday && styles.dayLabelToday, item.steps === 0 && styles.zeroSteps]}>
                      {stepLabel}
                    </Text>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          { height: `${heightPct}%` },
                          item.isToday && styles.barFillToday,
                        ]}
                      />
                    </View>
                    <Text
                      style={[
                        styles.dayLabel,
                        isSelected && styles.dayLabelSelected,
                        item.isToday && styles.dayLabelToday,
                      ]}>
                      {item.dayName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {selectedWeeklyDay && (
              <View style={styles.weeklyDetail}>
                <Text style={styles.weeklyDetailDay}>
                  {new Date(`${selectedWeeklyDay.localDate}T00:00:00Z`).toLocaleDateString('vi-VN', {
                    weekday: 'long', timeZone: 'UTC',
                  })}
                </Text>
                <Text style={styles.weeklyDetailMetrics}>
                  {selectedWeeklyDay.steps.toLocaleString('vi-VN')} bước · {Math.round(selectedWeeklyDay.caloriesBurned).toLocaleString('vi-VN')} kcal
                </Text>
              </View>
            )}
          </>}
        </View>

        {/* Workouts History */}
        <SectionHeader
          title={selectedDate === today ? 'Lịch sử hoạt động hôm nay' : `Lịch sử hoạt động · ${selectedDate}`}
          subtitle="Các bài tập bạn đã hoàn thành"
        />

        {daily && workouts.length === 0 && <Text style={styles.fieldLabel}>Chưa có bài tập trong ngày này.</Text>}
        {workouts.map((workout) => (
          <View key={workout.id}>
            <WorkoutItemCard workout={workout} />
            {'startedAt' in workout && <View style={styles.recordActions}>
              <Button size="sm" variant="outline" title="Sửa" disabled={busy || !!pendingActivity}
                onPress={() => openEdit(workout)} />
              <Button size="sm" variant="outline" title="Xóa" disabled={busy}
                onPress={() => Alert.alert('Xóa bài tập?', workout.title, [
                  { text: 'Hủy', style: 'cancel' },
                  { text: 'Xóa', style: 'destructive', onPress: () => {
                    void runMutation(() => deleteActivityRecord(workout.id), () => {});
                  } },
                ])} />
            </View>}
          </View>
        ))}

        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* Modal Ghi nhận hoạt động mới */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => { if (!lock.current) setModalVisible(false); }}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>{editing ? 'Chỉnh sửa bài tập' : 'Ghi nhận bài tập'}</Text>
                <Text style={styles.modalSubtitle}>Calo tiêu hao và thời lượng</Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.7}
                disabled={busy}
                onPress={() => setModalVisible(false)}
                style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color={Colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {/* Select Exercise Type */}
            {editing ? <>
              <Text style={styles.fieldLabel}>Tên, ngày và calo tiêu hao</Text>
              <TextInput style={styles.durationInput} value={editTitle} onChangeText={setEditTitle}
                accessibilityLabel="Tên bài tập" editable={!busy} />
              <TextInput style={styles.durationInput} value={editDate} onChangeText={setEditDate}
                accessibilityLabel="Ngày bài tập" placeholder="YYYY-MM-DD" editable={!busy} />
              <TextInput style={styles.durationInput} value={editCalories} onChangeText={setEditCalories}
                accessibilityLabel="Calo tiêu hao" keyboardType="decimal-pad" editable={!busy} />
            </> : <ActivityCatalogPicker draft={draft} change={changeDraft}
              disabled={formLocked} recent={recentSports} />}

            {showDistance && <>
              <Text style={styles.fieldLabel}>Quãng đường di chuyển (km)</Text>
              <View style={styles.durationInputRow}>
                <TextInput style={styles.durationInput} value={distanceInput}
                  onChangeText={setDistanceInput} accessibilityLabel="Quãng đường di chuyển (km)"
                  placeholder="Không bắt buộc" keyboardType="decimal-pad" editable={!formLocked} />
                <Text style={styles.durationUnitText}>km</Text>
              </View>
            </>}

            {/* Duration Input & Quick Chips */}
            <Text style={styles.fieldLabel}>Thời lượng vận động (phút):</Text>
            <View style={styles.durationInputRow}>
              <TextInput
                style={styles.durationInput}
                value={durationInput}
                editable={!formLocked}
                onChangeText={(t) => setDurationInput(t.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
                maxLength={3}
              />
              <Text style={styles.durationUnitText}>phút</Text>
            </View>

            <View style={styles.quickDurationRow}>
              {[15, 30, 45, 60].map((mins) => (
                <TouchableOpacity
                  key={mins}
                  disabled={formLocked}
                  onPress={() => setDurationInput(String(mins))}
                  style={[
                    styles.quickDurationBtn,
                    durationNum === mins && styles.quickDurationBtnActive,
                  ]}>
                  <Text
                    style={[
                      styles.quickDurationText,
                      durationNum === mins && styles.quickDurationTextActive,
                    ]}>
                    {mins} phút
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {!editing && !pending && parsedDistance === null &&
              <Text style={styles.fieldLabel}>Quãng đường phải lớn hơn 0 km hoặc để trống.</Text>}
            {!editing && <View style={styles.burnedPreviewCard}>
              <View style={styles.burnedPreviewHeader}>
                <Ionicons name="flame" size={20} color={Colors.calories} />
                <Text style={styles.burnedPreviewTitle}>Calo tiêu hao ước tính</Text>
              </View>
              <Text style={styles.burnedPreviewVal}>
                {pending?.input.caloriesBurned ?? estimatedCalories ?? '—'}
                <Text style={styles.burnedPreviewUnit}> kcal</Text>
              </Text>
              <Text style={styles.burnedPreviewDesc}>
                {pending ? 'Thử lại với thông số đã gửi.'
                  : draft.custom && draft.group ? 'Ước tính tham khảo theo nhóm vận động đã chọn.'
                  : 'Ước tính theo môn, cường độ và thời lượng.'}
              </Text>
            </View>}

            {/* Save Button */}
            {!!error && <Text style={styles.fieldLabel}>{error}</Text>}
            <Button
              title={editing ? 'Lưu thay đổi' : pending ? 'Thử lưu lại' : 'Ghi nhận bài tập'}
              onPress={handleSaveWorkout}
              disabled={busy || (!pending && (durationNum <= 0 ||
                (!editing && (estimatedCalories === null || !workoutTitle || parsedDistance === null))))}
              loading={busy}
              variant="primary"
              size="lg"
              fullWidth
              style={styles.saveBtn}
            />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  recordActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: Spacing.sm, marginBottom: Spacing.md },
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
  mainCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xxl,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetBadge: {
    backgroundColor: Colors.secondary,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.round,
  },
  targetBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.primaryDark,
  },
  stepNumberRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: Spacing.sm,
  },
  stepBigNumber: {
    fontSize: 34,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  stepUnit: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginLeft: 6,
  },
  stepBar: {
    marginBottom: Spacing.lg,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  statLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  statDivider: {
    width: 1,
    height: 30,
    backgroundColor: Colors.border,
  },
  weeklyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  weeklyHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.sm,
    rowGap: Spacing.xs,
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  weeklyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  weeklyAvg: {
    fontSize: 11,
    color: Colors.textSecondary,
    flexShrink: 1,
  },
  chartContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'stretch',
    columnGap: Spacing.xs,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.sm,
  },
  chartBarCol: {
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  stepBarNumber: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
    width: '100%',
    textAlign: 'center',
  },
  zeroSteps: {
    color: Colors.textTertiary,
  },
  barTrack: {
    width: 14,
    height: 96,
    backgroundColor: Colors.background,
    borderRadius: 7,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    backgroundColor: Colors.secondaryDark,
    borderRadius: 7,
  },
  barFillToday: {
    backgroundColor: Colors.primary,
  },
  dayLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 3,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
  },
  dayLabelSelected: {
    backgroundColor: Colors.primaryLight,
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  dayLabelToday: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  weeklyDetail: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.sm,
    rowGap: Spacing.xs,
    marginTop: Spacing.sm,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  weeklyDetailDay: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  weeklyDetailMetrics: {
    color: Colors.textSecondary,
    fontSize: 12,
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
    maxHeight: '92%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: BorderRadius.xxl,
    borderTopRightRadius: BorderRadius.xxl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xl,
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
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  durationInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.xs + 2,
    height: 48,
  },
  durationInput: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  durationUnitText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  quickDurationRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.md,
  },
  quickDurationBtn: {
    flex: 1,
    paddingVertical: 6,
    alignItems: 'center',
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  quickDurationBtnActive: {
    backgroundColor: Colors.secondary,
    borderColor: Colors.primary,
  },
  quickDurationText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  quickDurationTextActive: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  burnedPreviewCard: {
    backgroundColor: '#FEF5EE',
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#FADBD8',
    marginBottom: Spacing.lg,
  },
  burnedPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  burnedPreviewTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.warning,
  },
  burnedPreviewVal: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.warning,
    marginVertical: 2,
  },
  burnedPreviewUnit: {
    fontSize: 14,
    fontWeight: '600',
  },
  burnedPreviewDesc: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  saveBtn: {
    marginTop: Spacing.xs,
  },
});
