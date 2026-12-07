import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Switch,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { useAuth } from '@/context/AuthContext';
import { useHealth } from '@/context/HealthContext';
import { Avatar } from '@/components/ui/Avatar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { Gender, HealthGoal, ActivityLevel, UserProfile } from '@/types/user';
import type { HealthProfileInput } from '@/types/healthProfile';

const genderLabels: Record<Gender, string> = { male: 'Nam', female: 'Nữ', other: 'Khác' };

export default function ProfileScreen() {
  const { user } = useHealth();
  return user ? <ProfileContent key={user.id} user={user} /> : null;
}

function ProfileContent({ user }: { user: UserProfile }) {
  const router = useRouter();
  const { logout, isGuest } = useAuth();
  const { updateHealthProfile, updateUserProfile, healthProfileSaveError } = useHealth();

  // State cho Edit Profile Modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editGender, setEditGender] = useState(user.gender);
  const [editWater, setEditWater] = useState(String(user.dailyWaterTargetMl));
  const [editSteps, setEditSteps] = useState(String(user.dailyStepTarget));
  const [formError, setFormError] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const versionRef = useRef(0);
  useLayoutEffect(() => () => { versionRef.current += 1; }, []);
  const [editAge, setEditAge] = useState(user.age.toString());
  const [editHeight, setEditHeight] = useState(user.heightCm.toString());
  const [editWeight, setEditWeight] = useState(user.weightKg.toString());
  const [editTargetWeight, setEditTargetWeight] = useState(user.targetWeightKg.toString());
  const [editGoal, setEditGoal] = useState<HealthGoal>(user.healthGoal);
  const [editActivity, setEditActivity] = useState<ActivityLevel>(user.activityLevel);

  // State cho Cài đặt thông báo UI
  const [notifyWater, setNotifyWater] = useState(true);
  const [notifyActivity, setNotifyActivity] = useState(true);
  const [notifyMeals, setNotifyMeals] = useState(true);
  const [notifyBedtime, setNotifyBedtime] = useState(true);

  // State cho Cài đặt giao diện & Đơn vị
  const [darkMode, setDarkMode] = useState(false);
  const [unitMetric, setUnitMetric] = useState(true);

  // State cho Modal Privacy & FAQ
  const [privacyModalVisible, setPrivacyModalVisible] = useState(false);
  const [faqModalVisible, setFaqModalVisible] = useState(false);

  const completeLogout = async (): Promise<void> => {
    try {
      await logout();
      router.replace('/(auth)/welcome');
    } catch {
      Alert.alert(
        'Không thể đăng xuất',
        'Không thể xóa phiên đăng nhập an toàn. Vui lòng thử lại.',
      );
    }
  };

  const handleOpenEdit = () => {
    setEditGender(user.gender);
    setEditWater(String(user.dailyWaterTargetMl));
    setEditSteps(String(user.dailyStepTarget));
    setFormError(null);
    setSaveFailed(false);
    setEditAge(user.age.toString());
    setEditHeight(user.heightCm.toString());
    setEditWeight(user.weightKg.toString());
    setEditTargetWeight(user.targetWeightKg.toString());
    setEditGoal(user.healthGoal);
    setEditActivity(user.activityLevel);
    setEditModalVisible(true);
  };

  const closeEdit = () => {
    if (!savingRef.current) setEditModalVisible(false);
  };

  const handleSaveProfile = async () => {
    if (savingRef.current) return;
    setFormError(null);
    setSaveFailed(false);
    const input: HealthProfileInput = {
      age: Number(editAge),
      gender: editGender,
      heightCm: Number(editHeight),
      weightKg: Number(editWeight),
      targetWeightKg: Number(editTargetWeight),
      activityLevel: editActivity,
      healthGoal: editGoal,
      dailyWaterTargetMl: Number(editWater),
      dailyStepTarget: Number(editSteps),
    };
    const numericFields = [
      { value: input.age, label: 'Tuổi', min: 10, max: 120, integer: true },
      { value: input.heightCm, label: 'Chiều cao (cm)', min: 100, max: 250 },
      { value: input.weightKg, label: 'Cân nặng (kg)', min: 30, max: 300 },
      { value: input.targetWeightKg, label: 'Cân nặng mục tiêu (kg)', min: 30, max: 300 },
      { value: input.dailyWaterTargetMl, label: 'Mục tiêu nước (ml)', min: 500, max: 10000, integer: true },
      { value: input.dailyStepTarget, label: 'Mục tiêu bước chân', min: 1000, max: 100000, integer: true },
    ];
    const invalid = numericFields.find(({ value, min, max, integer }) =>
      !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value)),
    );
    if (invalid) {
      setFormError(`${invalid.label} phải là ${invalid.integer ? 'số nguyên' : 'số'} từ ${invalid.min} đến ${invalid.max}.`);
      return;
    }

    if (isGuest) {
      updateUserProfile(input);
      closeEdit();
      return;
    }

    const version = versionRef.current;
    savingRef.current = true;
    setSaving(true);
    try {
      const saved = await updateHealthProfile(input);
      if (version !== versionRef.current) return;
      if (saved) setEditModalVisible(false);
      else setSaveFailed(true);
    } finally {
      if (version === versionRef.current) {
        savingRef.current = false;
        setSaving(false);
      }
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Xác nhận đăng xuất',
      'Bạn có chắc chắn muốn đăng xuất phiên trải nghiệm demo?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Đăng xuất',
          style: 'destructive',
          onPress: () => {
            void completeLogout();
          },
        },
      ]
    );
  };

  // Helper hiển thị tên mục tiêu
  const getGoalLabel = (goal: HealthGoal) => {
    switch (goal) {
      case 'weight_loss':
        return 'Giảm mỡ & Giữ dáng';
      case 'muscle_gain':
        return 'Tăng cơ & Tăng cân nạc';
      case 'maintenance':
        return 'Duy trì cân nặng & Sức bền';
      case 'endurance':
        return 'Cải thiện sức bền & Thể lực';
      default:
        return 'Lối sống lành mạnh';
    }
  };

  // Helper hiển thị tên mức vận động
  const getActivityLabel = (lvl: ActivityLevel) => {
    switch (lvl) {
      case 'sedentary':
        return 'Ít vận động (Ngồi nhiều)';
      case 'light':
        return 'Nhẹ nhàng (1-2 buổi/tuần)';
      case 'moderate':
        return 'Vừa phải (3-5 buổi/tuần)';
      case 'very_active':
        return 'Cường độ cao (6-7 buổi/tuần)';
      default:
        return 'Vừa phải';
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}>
        {/* Profile Header Card */}
        <View style={[styles.profileCard, Shadows.card]}>
          <Avatar
            uri={user.avatar}
            name={user.name}
            size="lg"
            streak={user.streakDays}
          />

          <Text style={styles.profileName}>{user.name}</Text>
          <Text style={styles.profileEmail}>{user.email}</Text>

          <View style={styles.badgeRow}>
            <Badge label={`Chuỗi ${user.streakDays} ngày`} variant="warning" />
            <Badge label="Thành viên Pro" variant="secondary" />
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleOpenEdit}
            style={styles.editProfileBtn}>
            <Ionicons name="create-outline" size={16} color={Colors.primary} />
            <Text style={styles.editProfileBtnText}>Chỉnh sửa hồ sơ</Text>
          </TouchableOpacity>
        </View>

        {/* Body Metrics Summary Grid */}
        <SectionHeader title="Thông tin thể trạng & Mục tiêu" subtitle="Dữ liệu được dùng để tính calo & macro" />

        <View style={styles.metricsGrid}>
          <View style={[styles.metricTile, Shadows.subtle]}>
            <View style={styles.metricIconCircle}>
              <Ionicons name="speedometer-outline" size={16} color={Colors.primary} />
            </View>
            <Text style={styles.metricLabel}>Chỉ số BMI</Text>
            <Text style={styles.metricVal}>{user.bmi}</Text>
            <Badge
              label={user.bmi < 18.5 ? 'Gầy' : user.bmi <= 24.9 ? 'Bình thường' : 'Tiền béo phì'}
              variant="success"
            />
          </View>

          <View style={[styles.metricTile, Shadows.subtle]}>
            <View style={styles.metricIconCircle}>
              <Ionicons name="barbell-outline" size={16} color={Colors.calories} />
            </View>
            <Text style={styles.metricLabel}>Cân nặng</Text>
            <Text style={styles.metricVal}>{user.weightKg} kg</Text>
            <Text style={styles.metricTarget}>Mục tiêu: {user.targetWeightKg} kg</Text>
          </View>

          <View style={[styles.metricTile, Shadows.subtle]}>
            <View style={styles.metricIconCircle}>
              <Ionicons name="resize-outline" size={16} color={Colors.water} />
            </View>
            <Text style={styles.metricLabel}>Chiều cao & Tuổi</Text>
            <Text style={styles.metricVal}>{user.heightCm} cm</Text>
            <Text style={styles.metricTarget}>
              {user.age} tuổi • {genderLabels[user.gender]}
            </Text>
          </View>

          <View style={[styles.metricTile, Shadows.subtle]}>
            <View style={styles.metricIconCircle}>
              <Ionicons name="flame-outline" size={16} color="#E67E22" />
            </View>
            <Text style={styles.metricLabel}>Mục tiêu nạp / TDEE</Text>
            <Text style={styles.metricVal}>{user.dailyCalorieTarget}</Text>
            <Text style={styles.metricTarget}>TDEE: {user.tdee} kcal</Text>
          </View>
        </View>

        {/* Health Goal Details */}
        <View style={[styles.goalCard, Shadows.card]}>
          <View style={styles.goalRow}>
            <View style={styles.goalIconCircle}>
              <Ionicons name="trophy-outline" size={20} color={Colors.primary} />
            </View>
            <View style={styles.goalInfo}>
              <Text style={styles.goalTitle}>{getGoalLabel(user.healthGoal)}</Text>
              <Text style={styles.goalSubtitle}>Mức vận động: {getActivityLabel(user.activityLevel)}</Text>
            </View>
          </View>
        </View>

        {/* Cài đặt thông báo UI */}
        <SectionHeader title="Cài đặt thông báo" subtitle="Tùy chỉnh nhắc nhở thông minh trong ngày" />
        <View style={[styles.settingsGroup, Shadows.subtle]}>
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="water-outline" size={20} color={Colors.water} />
              <View>
                <Text style={styles.settingTitle}>Nhắc uống nước</Text>
                <Text style={styles.settingDesc}>Nhắc đều đặn mỗi 2 tiếng khi chưa đạt mục tiêu</Text>
              </View>
            </View>
            <Switch
              value={notifyWater}
              onValueChange={setNotifyWater}
              trackColor={{ false: Colors.borderLight, true: Colors.water }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="walk-outline" size={20} color={Colors.primary} />
              <View>
                <Text style={styles.settingTitle}>Nhắc nhở vận động</Text>
                <Text style={styles.settingDesc}>Báo khi bạn ngồi liên tục quá 60 phút</Text>
              </View>
            </View>
            <Switch
              value={notifyActivity}
              onValueChange={setNotifyActivity}
              trackColor={{ false: Colors.borderLight, true: Colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="restaurant-outline" size={20} color={Colors.calories} />
              <View>
                <Text style={styles.settingTitle}>Nhắc ghi nhận bữa ăn</Text>
                <Text style={styles.settingDesc}>Nhắc lúc 08:00, 12:30 và 19:30 mỗi ngày</Text>
              </View>
            </View>
            <Switch
              value={notifyMeals}
              onValueChange={setNotifyMeals}
              trackColor={{ false: Colors.borderLight, true: Colors.calories }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="moon-outline" size={20} color="#8E44AD" />
              <View>
                <Text style={styles.settingTitle}>Nhắc giờ đi ngủ</Text>
                <Text style={styles.settingDesc}>Nhắc trước giờ ngủ 30 phút để thả lỏng</Text>
              </View>
            </View>
            <Switch
              value={notifyBedtime}
              onValueChange={setNotifyBedtime}
              trackColor={{ false: Colors.borderLight, true: '#8E44AD' }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* Cài đặt giao diện & Đơn vị */}
        <SectionHeader title="Giao diện & Đơn vị" />
        <View style={[styles.settingsGroup, Shadows.subtle]}>
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="moon" size={20} color={Colors.textPrimary} />
              <View>
                <Text style={styles.settingTitle}>Giao diện Tối (Dark mode)</Text>
                <Text style={styles.settingDesc}>Bản demo chuyển theme hiển thị</Text>
              </View>
            </View>
            <Switch
              value={darkMode}
              onValueChange={setDarkMode}
              trackColor={{ false: Colors.borderLight, true: Colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="options-outline" size={20} color={Colors.textPrimary} />
              <View>
                <Text style={styles.settingTitle}>Hệ đơn vị (Metric)</Text>
                <Text style={styles.settingDesc}>{unitMetric ? 'Kilogram / Centimet' : 'Pounds / Inches'}</Text>
              </View>
            </View>
            <Switch
              value={unitMetric}
              onValueChange={setUnitMetric}
              trackColor={{ false: Colors.borderLight, true: Colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* Quyền riêng tư & Trợ giúp */}
        <SectionHeader title="Hỗ trợ & Pháp lý" />
        <View style={[styles.settingsGroup, Shadows.subtle]}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setPrivacyModalVisible(true)}
            style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="shield-checkmark-outline" size={20} color={Colors.primary} />
              <View>
                <Text style={styles.settingTitle}>Quyền riêng tư & Dữ liệu</Text>
                <Text style={styles.settingDesc}>Chính sách bảo mật dữ liệu sức khỏe cá nhân</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Colors.textTertiary} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setFaqModalVisible(true)}
            style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name="help-buoy-outline" size={20} color={Colors.primary} />
              <View>
                <Text style={styles.settingTitle}>Trợ giúp & Câu hỏi thường gặp</Text>
                <Text style={styles.settingDesc}>Cách tính calo, cách ghi nhật ký bữa ăn</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Colors.textTertiary} />
          </TouchableOpacity>
        </View>

        {/* Nút Đăng xuất demo */}
        <View style={styles.logoutWrapper}>
          <Button
            title="Đăng xuất (Demo)"
            onPress={handleLogout}
            variant="outline"
            fullWidth
          />
        </View>

        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* MODAL 1: CHỈNH SỬA HỒ SƠ */}
      <Modal
        visible={editModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={closeEdit}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Chỉnh sửa hồ sơ sức khỏe</Text>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={closeEdit}>
                <Ionicons name="close" size={22} color={Colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Giới tính:</Text>
              <View style={styles.optionList}>
                {(['male', 'female', 'other'] as const).map((gender) => (
                  <TouchableOpacity
                    key={gender}
                    disabled={saving}
                    onPress={() => setEditGender(gender)}
                    style={[styles.optionChip, editGender === gender && styles.optionChipActive]}>
                    <Text style={[styles.optionChipText, editGender === gender && styles.optionChipTextActive]}>
                      {genderLabels[gender]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.inputRow}>
                <View style={styles.inputCol}>
                  <Text style={styles.inputLabel}>Tuổi:</Text>
                  <TextInput
                    value={editAge}
                    editable={!saving}
                    onChangeText={setEditAge}
                    keyboardType="number-pad"
                    style={styles.textInput}
                  />
                </View>
                <View style={styles.inputCol}>
                  <Text style={styles.inputLabel}>Chiều cao (cm):</Text>
                  <TextInput
                    value={editHeight}
                    editable={!saving}
                    onChangeText={setEditHeight}
                    keyboardType="numeric"
                    style={styles.textInput}
                  />
                </View>
              </View>

              <View style={styles.inputRow}>
                <View style={styles.inputCol}>
                  <Text style={styles.inputLabel}>Cân nặng hiện tại (kg):</Text>
                  <TextInput
                    value={editWeight}
                    editable={!saving}
                    onChangeText={setEditWeight}
                    keyboardType="numeric"
                    style={styles.textInput}
                  />
                </View>
                <View style={styles.inputCol}>
                  <Text style={styles.inputLabel}>Mục tiêu (kg):</Text>
                  <TextInput
                    value={editTargetWeight}
                    editable={!saving}
                    onChangeText={setEditTargetWeight}
                    keyboardType="numeric"
                    style={styles.textInput}
                  />
                </View>
              </View>

              <Text style={styles.inputLabel}>Mục tiêu sức khỏe:</Text>
              <View style={styles.optionList}>
                {(['weight_loss', 'muscle_gain', 'maintenance', 'endurance'] as HealthGoal[]).map((g) => (
                  <TouchableOpacity
                    key={g}
                    disabled={saving}
                    activeOpacity={0.7}
                    onPress={() => setEditGoal(g)}
                    style={[
                      styles.optionChip,
                      editGoal === g && styles.optionChipActive,
                    ]}>
                    <Text
                      style={[
                        styles.optionChipText,
                        editGoal === g && styles.optionChipTextActive,
                      ]}>
                      {getGoalLabel(g)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Mức độ hoạt động:</Text>
              <View style={styles.optionList}>
                {(['sedentary', 'light', 'moderate', 'very_active'] as ActivityLevel[]).map((lvl) => (
                  <TouchableOpacity
                    key={lvl}
                    disabled={saving}
                    activeOpacity={0.7}
                    onPress={() => setEditActivity(lvl)}
                    style={[
                      styles.optionChip,
                      editActivity === lvl && styles.optionChipActive,
                    ]}>
                    <Text
                      style={[
                        styles.optionChipText,
                        editActivity === lvl && styles.optionChipTextActive,
                      ]}>
                      {getActivityLabel(lvl)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.inputRow}>
                <View style={styles.inputCol}>
                  <Text style={styles.inputLabel}>Mục tiêu nước (ml):</Text>
                  <TextInput value={editWater} editable={!saving} onChangeText={setEditWater} keyboardType="number-pad" style={styles.textInput} />
                </View>
                <View style={styles.inputCol}>
                  <Text style={styles.inputLabel}>Mục tiêu bước chân:</Text>
                  <TextInput value={editSteps} editable={!saving} onChangeText={setEditSteps} keyboardType="number-pad" style={styles.textInput} />
                </View>
              </View>

              {(formError || saveFailed) && (
                <Text style={styles.inputLabel}>
                  {formError ?? healthProfileSaveError ?? 'Không thể lưu hồ sơ. Vui lòng thử lại.'}
                </Text>
              )}
              <View style={styles.modalActionRow}>
                <Button
                  title="Hủy"
                  variant="outline"
                  onPress={closeEdit}
                  disabled={saving}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Lưu thay đổi"
                  variant="primary"
                  onPress={() => { void handleSaveProfile(); }}
                  loading={saving}
                  style={{ flex: 1 }}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* MODAL 2: QUYỀN RIÊNG TƯ & DỮ LIỆU */}
      <Modal
        visible={privacyModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setPrivacyModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Ionicons name="shield-checkmark" size={20} color={Colors.primary} />
                <Text style={styles.modalTitle}>Chính sách Quyền riêng tư</Text>
              </View>
              <TouchableOpacity onPress={() => setPrivacyModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.legalHeading}>1. Lưu trữ dữ liệu thiết bị</Text>
              <Text style={styles.legalText}>
                HealthMate AI hoạt động trên thiết bị di động của bạn. Trong phiên bản trải nghiệm hiện tại, mọi thông số chiều cao, cân nặng, nhật ký bữa ăn và số bước chân được lưu tạm trong bộ nhớ cục bộ (State/Storage) và hoàn toàn thuộc quyền kiểm soát của bạn.
              </Text>

              <Text style={styles.legalHeading}>2. Tính năng AI Demo</Text>
              <Text style={styles.legalText}>
                Trợ lý AI Chatbot sử dụng thuật toán mô phỏng nội bộ để phản hồi các thắc mắc về thực đơn và lịch tập. Ứng dụng không truyền tải dữ liệu sức khỏe nhạy cảm đến bất kỳ bên thứ ba nào khi chưa có sự xác nhận của người dùng.
              </Text>

              <Text style={styles.legalHeading}>3. Miễn trừ trách nhiệm Y tế</Text>
              <Text style={styles.legalText}>
                Các chỉ số BMR, TDEE và gợi ý calo mang tính tham khảo khoa học thông qua công thức chuẩn Mifflin-St Jeor. Không cấu thành chẩn đoán, phác đồ điều trị hay kê đơn y khoa.
              </Text>

              <Button
                title="Đã hiểu & Đồng ý"
                variant="primary"
                onPress={() => setPrivacyModalVisible(false)}
                style={{ marginTop: Spacing.lg }}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* MODAL 3: TRỢ GIÚP & FAQ */}
      <Modal
        visible={faqModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setFaqModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Ionicons name="help-buoy" size={20} color={Colors.primary} />
                <Text style={styles.modalTitle}>Câu hỏi thường gặp (FAQ)</Text>
              </View>
              <TouchableOpacity onPress={() => setFaqModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.faqQ}>Q: TDEE và Calo mục tiêu được tính thế nào?</Text>
              <Text style={styles.faqA}>
                A: Ứng dụng áp dụng công thức tiêu chuẩn Mifflin-St Jeor kết hợp với hệ số hoạt động thể chất. Nếu mục tiêu là giảm cân, hệ thống tự động trừ thâm hụt an toàn 300 - 500 kcal/ngày.
              </Text>

              <Text style={styles.faqQ}>Q: Làm sao để thêm món ăn ngoài danh sách có sẵn?</Text>
              <Text style={styles.faqA}>
                A: Tại tab Dinh dưỡng, bạn nhấn nút “+ Món ăn”, gõ tên món vào ô tìm kiếm hoặc chọn từ mock database để hệ thống tự động cộng dồn dinh dưỡng và calo.
              </Text>

              <Text style={styles.faqQ}>Q: Cách điều chỉnh lượng nước uống hàng ngày?</Text>
              <Text style={styles.faqA}>
                A: Bạn có thể trượt thanh kéo từ 500ml đến 4000ml hoặc nhấn nút -100 ml / +100 ml trên thẻ Nước uống để cập nhật tức thì.
              </Text>

              <Button
                title="Đóng trợ giúp"
                variant="primary"
                onPress={() => setFaqModalVisible(false)}
                style={{ marginTop: Spacing.lg }}
              />
            </ScrollView>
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
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xxl,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xxl,
    padding: Spacing.xl,
    alignItems: 'center',
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  profileName: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: Spacing.sm + 2,
  },
  profileEmail: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  editProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: BorderRadius.round,
    backgroundColor: Colors.primaryLight,
  },
  editProfileBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  metricTile: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    flexBasis: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  metricIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  metricVal: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginVertical: 2,
  },
  metricTarget: {
    fontSize: 11,
    color: Colors.textTertiary,
  },
  goalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  goalIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalInfo: {
    flex: 1,
  },
  goalTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  goalSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  settingsGroup: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: Spacing.md,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    flex: 1,
    paddingRight: Spacing.sm,
  },
  settingTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  settingDesc: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderLight,
  },
  logoutWrapper: {
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  bottomSpacer: {
    height: 24,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: BorderRadius.xxl,
    borderTopRightRadius: BorderRadius.xxl,
    padding: Spacing.lg,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  modalBody: {
    paddingVertical: Spacing.md,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 6,
    marginTop: 10,
  },
  textInput: {
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  inputRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  inputCol: {
    flex: 1,
  },
  optionList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  optionChip: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.round,
  },
  optionChipActive: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primary,
  },
  optionChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  optionChipTextActive: {
    fontWeight: '700',
    color: Colors.primary,
  },
  modalActionRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.xl,
    marginBottom: Spacing.lg,
  },
  legalHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: Spacing.md,
    marginBottom: 4,
  },
  legalText: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
  },
  faqQ: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primaryDark,
    marginTop: Spacing.md,
    marginBottom: 4,
  },
  faqA: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textSecondary,
  },
});
