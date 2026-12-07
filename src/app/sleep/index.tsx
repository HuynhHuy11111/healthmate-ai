import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { useHealthData } from '@/hooks/useHealthData';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SleepQuality } from '@/types/sleep';
import type { CreateSleepRecordInput, RemoteSleepRecord } from '@/types/sleep';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/apiClient';
import { Input } from '@/components/ui/Input';
import { localClock, sleepInterval } from '@/utils/sleepTime';

export default function SleepScreen() {
  const { status, authUser } = useAuth();
  if (status === 'guest') return <GuestSleepScreen />;
  return status === 'authenticated' && authUser ? <SleepJournal key={authUser.id} /> : null;
}

const qualityLabels = { good: 'Tốt', fair: 'Bình thường', poor: 'Kém' } as const;
const hoursLabel = (hours: number) => hours.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const makeSleepRequestId = () => `sleep-${Date.now()}-${Math.random().toString(36).slice(2)}`;

function SleepJournal() {
  const router = useRouter();
  const journal = useHealthData();
  const { sleepDaily, sleepWeekly, selectedSleepDate, sleepError, sleepWeeklyError,
    sleepLoading, sleepWeeklyLoading, loadDailySleep, loadWeeklySleep } = journal;
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RemoteSleepRecord | null>(null);
  const [wakeDate, setWakeDate] = useState(selectedSleepDate);
  const [bedtime, setBedtime] = useState('');
  const [wakeTime, setWakeTime] = useState('');
  const [quality, setQuality] = useState<SleepQuality | undefined>();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<CreateSleepRecordInput | null>(null);
  const lock = useRef(false);

  const clock = (stamp: string, record: RemoteSleepRecord) => localClock(new Date(stamp), record.timeZone);
  const unchanged = editing && wakeDate === editing.localDate && bedtime === clock(editing.startedAt, editing) &&
    wakeTime === clock(editing.endedAt, editing);
  const interval = unchanged ? editing : sleepInterval(wakeDate, bedtime, wakeTime, editing?.timeZone);
  const startForm = (record: RemoteSleepRecord | null) => {
    if (lock.current || (record && pending)) return;
    if (!pending) {
      setEditing(record);
      setWakeDate(record?.localDate ?? selectedSleepDate);
      setBedtime(record ? clock(record.startedAt, record) : '');
      setWakeTime(record ? clock(record.endedAt, record) : '');
      setQuality(record?.quality);
      setNote(record?.note ?? '');
      setError(null);
    }
    setOpen(true);
  };
  const run = async (action: () => Promise<unknown>, onSuccess: () => void) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      if (await action()) onSuccess();
    } catch (err) {
      const status = err instanceof ApiError ? err.status : undefined;
      if (status === 400) setPending(null);
      setError(status === 401 ? 'Phiên đăng nhập không hợp lệ.'
        : status === 404 ? 'Không tìm thấy nhật ký giấc ngủ.'
        : status === 409 ? 'Nhật ký đã thay đổi. Vui lòng tải lại.'
        : 'Không thể lưu thay đổi. Vui lòng thử lại.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const save = () => {
    if (!interval || lock.current) return;
    const { startedAt, endedAt, timeZone } = interval;
    const fields = { startedAt, endedAt, timeZone };
    let input = pending;
    if (!editing && !input) {
      input = { ...fields, quality, note: note.trim() || undefined,
        clientRequestId: makeSleepRequestId() };
      setPending(input);
    }
    void run(() => editing
      ? journal.updateSleepRecord(editing.id, { ...fields, quality: quality ?? null, note: note.trim() || null })
      : journal.createSleepRecord(input!), () => {
      setPending(null);
      setOpen(false);
      if (wakeDate !== selectedSleepDate) void loadDailySleep(wakeDate);
    });
  };
  const formLocked = busy || !!pending;
  const maxMinutes = Math.max(1, ...(sleepWeekly?.days ?? []).map((day) => day.totalSleepMinutes));

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} accessibilityLabel="Quay lại">
          <Ionicons name="arrow-back" size={20} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Giấc ngủ</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => startForm(null)} accessibilityLabel="Thêm nhật ký">
          <Ionicons name="add" size={22} color={Colors.textInverse} />
        </TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={styles.contentContainer}>
        <View style={[styles.mainCard, Shadows.card]}>
          <Text style={styles.durationSubtitle}>Ngày thức dậy · {selectedSleepDate}</Text>
          {sleepLoading ? <ActivityIndicator color={Colors.sleep} /> : sleepError ? <>
            <Text style={styles.durationSubtitle}>{sleepError}</Text>
            <Button title="Thử lại" size="sm" onPress={() => { void loadDailySleep(selectedSleepDate); }} />
          </> : sleepDaily && <>
            <Text style={styles.durationBigVal}>{hoursLabel(sleepDaily.summary.totalSleepHours)} <Text style={styles.durationUnit}>giờ</Text></Text>
            <Text style={styles.durationSubtitle}>{sleepDaily.records.length ? `${sleepDaily.records.length} phiên ngủ` : 'Chưa có nhật ký ngày này.'}</Text>
          </>}
        </View>
        <View style={[styles.weeklyCard, Shadows.card]}>
          <Text style={styles.weeklyTitle}>Giấc ngủ 7 ngày qua</Text>
          {sleepWeeklyLoading ? <ActivityIndicator color={Colors.sleep} /> : sleepWeeklyError ? <>
            <Text style={styles.durationSubtitle}>{sleepWeeklyError}</Text>
            <Button title="Thử lại" size="sm" onPress={() => { void loadWeeklySleep(); }} />
          </> : <View style={styles.chartContainer}>
            {sleepWeekly?.days.map((day) => (
              <TouchableOpacity key={day.localDate} style={styles.chartBarCol} disabled={busy}
                accessibilityRole="button" accessibilityState={{ selected: selectedSleepDate === day.localDate }}
                accessibilityLabel={`Xem nhật ký ngày ${day.localDate}, ${hoursLabel(day.totalSleepHours)} giờ`}
                onPress={() => { setError(null); void loadDailySleep(day.localDate); }}>
                <Text adjustsFontSizeToFit numberOfLines={1} style={styles.chartHourText}>{hoursLabel(day.totalSleepHours)}h</Text>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { height: `${day.totalSleepMinutes / maxMinutes * 100}%` },
                    selectedSleepDate === day.localDate && styles.barFillToday]} />
                </View>
                <Text style={[styles.dayLabel, selectedSleepDate === day.localDate && styles.dayLabelToday]}>{day.localDate.slice(8)}</Text>
              </TouchableOpacity>
            ))}
          </View>}
        </View>
        <Text style={styles.weeklyTitle}>Lịch sử giấc ngủ</Text>
        {error && !open && <Text accessibilityRole="alert" style={styles.durationSubtitle}>{error}</Text>}
        {sleepDaily?.records.map((record) => (
          <View key={record.id} style={[styles.weeklyCard, Shadows.card]}>
            <Text style={styles.weeklyTitle}>{clock(record.startedAt, record)} – {clock(record.endedAt, record)} · {hoursLabel(record.durationMinutes / 60)} giờ</Text>
            <Text style={styles.durationSubtitle}>{record.localDate}{record.quality ? ` · ${qualityLabels[record.quality]}` : ''}</Text>
            {!!record.note && <Text style={styles.durationSubtitle}>{record.note}</Text>}
            <View style={styles.qualityRow}>
              <Button title="Sửa" size="sm" variant="outline" disabled={busy || !!pending} onPress={() => startForm(record)} />
              <Button title="Xóa" size="sm" variant="outline" disabled={busy} onPress={() => Alert.alert(
                'Xóa nhật ký giấc ngủ?', record.localDate, [
                  { text: 'Hủy', style: 'cancel' },
                  { text: 'Xóa', style: 'destructive', onPress: () => { void run(() => journal.deleteSleepRecord(record.id), () => {}); } },
                ],
              )} />
            </View>
          </View>
        ))}
      </ScrollView>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => { if (!busy) setOpen(false); }}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { maxHeight: '90%' }]}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{editing ? 'Sửa nhật ký' : 'Ghi nhật ký giấc ngủ'}</Text>
                <Button title="Đóng" variant="outline" size="sm" disabled={busy} onPress={() => setOpen(false)} />
              </View>
              <Input label="Ngày thức dậy" placeholder="YYYY-MM-DD" value={wakeDate} onChangeText={setWakeDate} editable={!formLocked} />
              <Input label="Giờ bắt đầu ngủ" placeholder="HH:mm" value={bedtime} onChangeText={setBedtime} editable={!formLocked} />
              <Input label="Giờ thức dậy" placeholder="HH:mm" value={wakeTime} onChangeText={setWakeTime} editable={!formLocked} />
              <Text style={styles.durationSubtitle}>{interval
                ? `Thời lượng: ${hoursLabel(interval.durationMinutes / 60)} giờ · Ngày ghi nhận: ${wakeDate} · ${interval.timeZone}`
                : 'Nhập ngày và hai giờ hợp lệ để tính thời lượng.'}</Text>
              <View style={styles.qualityRow}>
                {(Object.keys(qualityLabels) as SleepQuality[]).map((item) => (
                  <Button key={item} size="sm" variant={quality === item ? 'primary' : 'outline'} disabled={formLocked}
                    title={qualityLabels[item]} onPress={() => setQuality(quality === item ? undefined : item)} />
                ))}
              </View>
              <Input label="Ghi chú (tùy chọn)" value={note} onChangeText={setNote} maxLength={1000} editable={!formLocked} />
              {error && <Text accessibilityRole="alert" style={styles.durationSubtitle}>{error}</Text>}
              <Button title={pending && error ? 'Thử lưu lại' : 'Lưu nhật ký'} disabled={!interval || busy}
                loading={busy} onPress={save} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function GuestSleepScreen() {
  const router = useRouter();
  const { sleep, sleepHours, sleepProgressPct, recordSleep } = useHealthData();

  const [modalVisible, setModalVisible] = useState(false);
  const [bedtimeInput, setBedtimeInput] = useState(sleep.bedtime);
  const [wakeTimeInput, setWakeTimeInput] = useState(sleep.wakeTime);
  const [hoursSelected, setHoursSelected] = useState<number>(7.5);
  const [qualitySelected, setQualitySelected] = useState<SleepQuality>('good');
  const [notesInput, setNotesInput] = useState('Thức dậy tỉnh táo, hồi phục năng lượng tốt');

  const maxSleepHours = 10;

  const handleSaveSleep = () => {
    const durationMinutes = Math.round(hoursSelected * 60);
    recordSleep(bedtimeInput, wakeTimeInput, durationMinutes, qualitySelected, notesInput);
    setModalVisible(false);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.back()}
          style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Theo dõi giấc ngủ</Text>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setModalVisible(true)}
          style={styles.addBtn}>
          <Ionicons name="add" size={20} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}>
        {/* Main Sleep Duration Showcase Card */}
        <View style={[styles.mainCard, Shadows.card]}>
          <View style={styles.mainTopRow}>
            <View style={styles.moonIconCircle}>
              <Ionicons name="moon" size={26} color={Colors.sleep} />
            </View>
            <View style={styles.qualityPill}>
              <Text style={styles.qualityPillText}>
                {sleep.quality === 'good' ? '✨ Ngủ sâu & Tốt' : 'Bình thường'}
              </Text>
            </View>
          </View>

          <Text style={styles.durationBigVal}>{sleepHours} <Text style={styles.durationUnit}>giờ</Text></Text>
          <Text style={styles.durationSubtitle}>
            Thời gian ngủ đêm qua ({sleep.bedtime} - {sleep.wakeTime})
          </Text>

          <ProgressBar
            progress={sleepProgressPct}
            color={Colors.sleep}
            height={8}
            style={styles.progressBar}
          />

          <View style={styles.targetRow}>
            <Text style={styles.targetLabel}>Tiến độ: {sleepProgressPct}%</Text>
            <Text style={styles.targetVal}>Mục tiêu: {sleep.targetHours} giờ/đêm</Text>
          </View>

          {/* Sleep Stages Breakdown */}
          <View style={styles.stagesRow}>
            <View style={styles.stageCol}>
              <Text style={styles.stageVal}>1h 50p</Text>
              <Text style={styles.stageLbl}>Ngủ sâu (Deep)</Text>
            </View>
            <View style={styles.stageDivider} />
            <View style={styles.stageCol}>
              <Text style={styles.stageVal}>4h 00p</Text>
              <Text style={styles.stageLbl}>Ngủ nông (Light)</Text>
            </View>
            <View style={styles.stageDivider} />
            <View style={styles.stageCol}>
              <Text style={styles.stageVal}>1h 40p</Text>
              <Text style={styles.stageLbl}>Mơ (REM)</Text>
            </View>
          </View>
        </View>

        {/* Reference Sleep Target by Age */}
        <View style={[styles.infoCard, Shadows.subtle]}>
          <View style={styles.infoTop}>
            <Ionicons name="information-circle-outline" size={18} color={Colors.primary} />
            <Text style={styles.infoTitle}>Khuyến nghị thời lượng ngủ (Theo nhóm tuổi):</Text>
          </View>
          <View style={styles.ageList}>
            <View style={styles.ageRow}>
              <Text style={styles.ageLabel}>• Người lớn (18 - 64 tuổi):</Text>
              <Text style={styles.ageVal}>7 - 9 giờ / đêm (Đang áp dụng)</Text>
            </View>
            <View style={styles.ageRow}>
              <Text style={styles.ageLabel}>• Người cao tuổi (≥ 65 tuổi):</Text>
              <Text style={styles.ageVal}>7 - 8 giờ / đêm</Text>
            </View>
            <View style={styles.ageRow}>
              <Text style={styles.ageLabel}>• Thanh thiếu niên (14 - 17 tuổi):</Text>
              <Text style={styles.ageVal}>8 - 10 giờ / đêm</Text>
            </View>
          </View>
        </View>

        {/* Weekly Sleep Trend Chart */}
        <View style={[styles.weeklyCard, Shadows.card]}>
          <View style={styles.weeklyHeader}>
            <Text style={styles.weeklyTitle}>Biểu đồ giấc ngủ 7 ngày qua</Text>
            <Text style={styles.weeklyAvg}>TB: 7.5h / đêm</Text>
          </View>

          <View style={styles.chartContainer}>
            {sleep.weeklySleep.map((item, index) => {
              const heightPct = Math.round((item.hours / maxSleepHours) * 100);
              return (
                <View key={index} style={styles.chartBarCol}>
                  <Text style={styles.chartHourText}>{item.hours}h</Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        { height: `${heightPct}%` },
                        item.isToday && styles.barFillToday,
                      ]}
                    />
                  </View>
                  <Text style={[styles.dayLabel, item.isToday && styles.dayLabelToday]}>
                    {item.dayName}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Add Record Trigger Button */}
        <Button
          title="+ Ghi nhận giấc ngủ đêm qua"
          onPress={() => setModalVisible(true)}
          variant="primary"
          size="lg"
          fullWidth
          icon={<Ionicons name="moon-outline" size={18} color="#FFFFFF" />}
          style={styles.actionBtn}
        />
      </ScrollView>

      {/* Modal Thêm nhật ký giấc ngủ */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Ghi nhật ký giấc ngủ</Text>
                <Text style={styles.modalSubtitle}>Đánh giá thời lượng và chất lượng nghỉ ngơi</Text>
              </View>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={Colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {/* Time inputs */}
            <View style={styles.timeInputsRow}>
              <View style={styles.timeInputCol}>
                <Text style={styles.inputLabel}>Giờ bắt đầu ngủ:</Text>
                <TextInput
                  value={bedtimeInput}
                  onChangeText={setBedtimeInput}
                  style={styles.timeInput}
                  placeholder="23:15"
                />
              </View>

              <View style={styles.timeInputCol}>
                <Text style={styles.inputLabel}>Giờ thức dậy:</Text>
                <TextInput
                  value={wakeTimeInput}
                  onChangeText={setWakeTimeInput}
                  style={styles.timeInput}
                  placeholder="06:45"
                />
              </View>
            </View>

            {/* Hours selector buttons */}
            <Text style={styles.inputLabel}>Tổng thời lượng ngủ:</Text>
            <View style={styles.hoursRow}>
              {[6.0, 7.0, 7.5, 8.0, 8.5].map((h) => (
                <TouchableOpacity
                  key={h}
                  onPress={() => setHoursSelected(h)}
                  style={[
                    styles.hourChip,
                    hoursSelected === h && styles.hourChipActive,
                  ]}>
                  <Text
                    style={[
                      styles.hourChipText,
                      hoursSelected === h && styles.hourChipTextActive,
                    ]}>
                    {h}h
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Quality selector */}
            <Text style={styles.inputLabel}>Chất lượng giấc ngủ:</Text>
            <View style={styles.qualityRow}>
              {(
                [
                  { key: 'good', label: 'Tốt (Ngủ sâu)' },
                  { key: 'fair', label: 'Bình thường' },
                  { key: 'poor', label: 'Kém (Chập chờn)' },
                ] as const
              ).map((q) => (
                <TouchableOpacity
                  key={q.key}
                  onPress={() => setQualitySelected(q.key)}
                  style={[
                    styles.qualityChip,
                    qualitySelected === q.key && styles.qualityChipActive,
                  ]}>
                  <Text
                    style={[
                      styles.qualityChipText,
                      qualitySelected === q.key && styles.qualityChipTextActive,
                    ]}>
                    {q.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Notes */}
            <Text style={styles.inputLabel}>Ghi chú cảm giác thức dậy:</Text>
            <TextInput
              value={notesInput}
              onChangeText={setNotesInput}
              style={styles.notesInput}
              placeholder="Ví dụ: Tỉnh táo, không bị mỏi lưng..."
            />

            <Button
              title={`Lưu nhật ký (${hoursSelected} giờ)`}
              onPress={handleSaveSleep}
              variant="primary"
              size="lg"
              fullWidth
              style={styles.modalSaveBtn}
            />
          </View>
        </View>
      </Modal>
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
    width: 38,
    height: 38,
    borderRadius: 19,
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
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xxl,
  },
  mainCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xxl,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  mainTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  moonIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.sleepLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qualityPill: {
    backgroundColor: Colors.sleepLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: BorderRadius.round,
  },
  qualityPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.sleep,
  },
  durationBigVal: {
    fontSize: 34,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  durationUnit: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  durationSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
  },
  progressBar: {
    marginBottom: 6,
  },
  targetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  targetLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  targetVal: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  stagesRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  stageCol: {
    alignItems: 'center',
  },
  stageVal: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  stageLbl: {
    fontSize: 10,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  stageDivider: {
    width: 1,
    height: 26,
    backgroundColor: Colors.border,
  },
  infoCard: {
    backgroundColor: Colors.secondary,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  infoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  infoTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  ageList: {
    gap: 3,
  },
  ageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  ageLabel: {
    fontSize: 11,
    color: Colors.primaryDark,
  },
  ageVal: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.primaryDark,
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
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  weeklyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  weeklyAvg: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  chartContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 120,
  },
  chartBarCol: {
    alignItems: 'center',
    flex: 1,
  },
  chartHourText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textTertiary,
    marginBottom: 4,
  },
  barTrack: {
    width: 14,
    height: 75,
    backgroundColor: Colors.background,
    borderRadius: 7,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    backgroundColor: '#D7BDE2',
    borderRadius: 7,
  },
  barFillToday: {
    backgroundColor: Colors.sleep,
  },
  dayLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 6,
  },
  dayLabelToday: {
    color: Colors.sleep,
    fontWeight: '700',
  },
  actionBtn: {
    marginBottom: Spacing.xl,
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
    fontSize: 12,
    color: Colors.textSecondary,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeInputsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  timeInputCol: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  timeInput: {
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    height: 44,
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  hoursRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: Spacing.md,
  },
  hourChip: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  hourChipActive: {
    backgroundColor: Colors.sleepLight,
    borderColor: Colors.sleep,
  },
  hourChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  hourChipTextActive: {
    color: Colors.sleep,
    fontWeight: '700',
  },
  qualityRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: Spacing.md,
  },
  qualityChip: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  qualityChipActive: {
    backgroundColor: Colors.secondary,
    borderColor: Colors.primary,
  },
  qualityChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  qualityChipTextActive: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  notesInput: {
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    height: 44,
    fontSize: 13,
    color: Colors.textPrimary,
    marginBottom: Spacing.lg,
  },
  modalSaveBtn: {
    marginTop: Spacing.xs,
  },
});

