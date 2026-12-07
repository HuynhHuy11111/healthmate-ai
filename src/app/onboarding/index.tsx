import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { SelectionCard } from '@/components/ui/SelectionCard';
import { StepperIndicator } from '@/components/ui/StepperIndicator';
import { Badge } from '@/components/ui/Badge';
import { useAuth } from '@/context/AuthContext';
import { useHealth } from '@/context/HealthContext';
import { mockUser } from '@/data/mockUser';
import { calculateBmi, getBmiStatus } from '@/utils/calculators';
import { Gender, ActivityLevel, HealthGoal } from '@/types/user';
import type { HealthProfileInput } from '@/types/healthProfile';

const TOTAL_STEPS = 5;

const stepTitles = [
  'Hồ sơ cơ bản',
  'Chỉ số thể chất',
  'Mức độ vận động',
  'Mục tiêu sức khỏe',
  'Nghỉ ngơi & Nước uống',
];

export default function OnboardingScreen() {
  const { status, authUser } = useAuth();
  return <OnboardingForm key={`${status}:${authUser?.id ?? ''}`} />;
}

function OnboardingForm() {
  const router = useRouter();
  const {
    status, authUser, onboardingData, updateOnboardingData, completeOnboarding, updateAccountName,
  } = useAuth();
  const {
    user,
    healthProfileSaving,
    hasLoadedHealthProfile,
    healthProfileLoadError,
    refreshHealthProfile,
    saveHealthProfile,
    updateUserProfile,
  } = useHealth();

  const [currentStep, setCurrentStep] = useState(1);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const sessionVersionRef = useRef(0);
  const accountId = authUser?.id;
  const awaitingProfile =
    status === 'authenticated' && !hasLoadedHealthProfile && currentStep === TOTAL_STEPS;

  useLayoutEffect(() => {
    return () => {
      sessionVersionRef.current += 1;
      submittingRef.current = false;
    };
  }, [status, accountId]);

  // Step 1: Basic Info
  const [name, setName] = useState(onboardingData.name || authUser?.name || user?.name || '');
  const [age, setAge] = useState(String(onboardingData.age || 26));
  const [gender, setGender] = useState<Gender>(onboardingData.gender || 'male');
  const [nameError, setNameError] = useState('');
  const [ageError, setAgeError] = useState('');

  // Step 2: Body Metrics
  const [heightCm, setHeightCm] = useState(String(onboardingData.heightCm || 175));
  const [weightKg, setWeightKg] = useState(String(onboardingData.weightKg || 68.5));
  const [targetWeightKg, setTargetWeightKg] = useState(String(onboardingData.targetWeightKg || 65.0));
  const [heightError, setHeightError] = useState('');
  const [weightError, setWeightError] = useState('');

  // Step 3: Activity Level
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    onboardingData.activityLevel || 'moderate'
  );

  // Step 4: Health Goal
  const [healthGoal, setHealthGoal] = useState<HealthGoal>(
    onboardingData.healthGoal || 'weight_loss'
  );

  // Step 5: Sleep & Water
  const [bedtime, setBedtime] = useState(onboardingData.bedtime || '23:00');
  const [wakeTime, setWakeTime] = useState(onboardingData.wakeTime || '06:30');
  const [dailyWaterTargetMl, setDailyWaterTargetMl] = useState(
    onboardingData.dailyWaterTargetMl || 2500
  );

  // Calculated Realtime BMI
  const numHeight = parseFloat(heightCm) || 0;
  const numWeight = parseFloat(weightKg) || 0;
  const currentBmi = calculateBmi(numWeight, numHeight);
  const bmiInfo = getBmiStatus(currentBmi);

  // Validation per step
  const validateStep = (step: number): boolean => {
    if (step === 1) {
      let valid = true;
      setNameError('');
      setAgeError('');
      if (!name.trim()) {
        setNameError('Vui lòng nhập tên hiển thị.');
        valid = false;
      }
      const numAge = parseInt(age, 10);
      if (!age || isNaN(numAge) || numAge < 10 || numAge > 120) {
        setAgeError('Độ tuổi không hợp lệ (10 - 120).');
        valid = false;
      }
      return valid;
    }

    if (step === 2) {
      let valid = true;
      setHeightError('');
      setWeightError('');
      if (!numHeight || numHeight < 100 || numHeight > 250) {
        setHeightError('Chiều cao hợp lệ từ 100 - 250 cm.');
        valid = false;
      }
      if (!numWeight || numWeight < 30 || numWeight > 300) {
        setWeightError('Cân nặng hợp lệ từ 30 - 300 kg.');
        valid = false;
      }
      return valid;
    }

    return true;
  };

  const handleNext = async () => {
    if (submittingRef.current || healthProfileSaving || !validateStep(currentStep)) return;
    if (awaitingProfile) {
      if (healthProfileLoadError) await refreshHealthProfile();
      return;
    }
    setSubmitError(null);

    // Save state intermediate
    if (currentStep === 1) {
      updateOnboardingData({
        name: name.trim(),
        age: parseInt(age, 10),
        gender,
      });
    } else if (currentStep === 2) {
      updateOnboardingData({
        heightCm: numHeight,
        weightKg: numWeight,
        targetWeightKg: parseFloat(targetWeightKg) || numWeight,
      });
    } else if (currentStep === 3) {
      updateOnboardingData({ activityLevel });
    } else if (currentStep === 4) {
      updateOnboardingData({ healthGoal });
    }

    if (currentStep < TOTAL_STEPS) {
      setCurrentStep((prev) => prev + 1);
    } else {
      const healthFields = {
        age: parseInt(age, 10),
        gender,
        heightCm: parseFloat(heightCm),
        weightKg: parseFloat(weightKg),
        targetWeightKg: parseFloat(targetWeightKg),
        activityLevel,
        healthGoal,
        dailyWaterTargetMl,
      };

      if (status === 'authenticated' && accountId) {
        if (!validateStep(1)) {
          setCurrentStep(1);
          return;
        }
        if (!validateStep(2)) {
          setCurrentStep(2);
          return;
        }

        const targetWeight = Number(targetWeightKg);
        if (!Number.isFinite(targetWeight) || targetWeight < 30 || targetWeight > 300) {
          setSubmitError('Cân nặng mục tiêu phải từ 30–300 kg');
          return;
        }
        if (!Number.isInteger(dailyWaterTargetMl) ||
          dailyWaterTargetMl < 500 || dailyWaterTargetMl > 10000) {
          setSubmitError('Mục tiêu nước phải từ 500–10.000 ml');
          return;
        }

        const dailyStepTarget = mockUser.dailyStepTarget;
        if (!Number.isInteger(dailyStepTarget) || dailyStepTarget < 1000 || dailyStepTarget > 100000) {
          setSubmitError('Mục tiêu bước chân không hợp lệ');
          return;
        }
        const input: HealthProfileInput = {
          ...healthFields,
          targetWeightKg: targetWeight,
          dailyStepTarget,
        };
        const sessionVersion = sessionVersionRef.current;
        submittingRef.current = true;
        setSubmitting(true);
        try {
          const accountName = onboardingData.name.trim();
          if (accountName !== authUser.name) {
            if (accountName.length < 2) {
              setCurrentStep(1);
              setNameError('Tên hiển thị phải có ít nhất 2 ký tự.');
              return;
            }
            let nameUpdated: boolean;
            try {
              nameUpdated = await updateAccountName(accountName);
            } catch {
              nameUpdated = false;
            }
            if (sessionVersion !== sessionVersionRef.current) return;
            if (!nameUpdated) {
              setSubmitError('Không thể lưu tên. Nhấn để thử lại');
              return;
            }
          }
          const saved = await saveHealthProfile(input);
          if (sessionVersion !== sessionVersionRef.current) return;
          if (!saved) {
            setSubmitError('Lưu thất bại. Nhấn để thử lại');
            return;
          }
          updateOnboardingData({ bedtime, wakeTime, dailyWaterTargetMl });
          updateUserProfile(input);
          completeOnboarding();
        } finally {
          if (sessionVersion === sessionVersionRef.current) {
            submittingRef.current = false;
            setSubmitting(false);
          }
        }
        return;
      }

      if (status !== 'guest') {
        setSubmitError('Vui lòng đăng nhập để lưu hồ sơ');
        return;
      }

      updateOnboardingData({ bedtime, wakeTime, dailyWaterTargetMl });
      updateUserProfile(healthFields);
      completeOnboarding();
      router.replace('/(tabs)');
    }
  };

  const handleBack = () => {
    if (submittingRef.current || healthProfileSaving) return;
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1);
    } else if (status === 'guest') {
      router.back();
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      {/* Top Bar with Back and Skip */}
      <View style={styles.topBar}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={handleBack}
          disabled={status !== 'guest' && currentStep === 1}
          style={styles.navButton}>
          <Ionicons name="arrow-back" size={20} color={Colors.textPrimary} />
        </TouchableOpacity>

        <View style={styles.brandBadge}>
          <Ionicons name="heart" size={14} color={Colors.primary} />
          <Text style={styles.brandBadgeText}>Thiết lập hồ sơ</Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.7}
          disabled={status !== 'guest'}
          onPress={() => {
            if (status === 'guest' && !submittingRef.current && !healthProfileSaving) {
              router.replace('/(tabs)');
            }
          }}
          style={[styles.skipButton, status !== 'guest' && { opacity: 0 }]}>
          <Text style={styles.skipButtonText}>Bỏ qua</Text>
        </TouchableOpacity>
      </View>

      {/* Progress Stepper */}
      <View style={styles.stepperWrap}>
        <StepperIndicator
          currentStep={currentStep}
          totalSteps={TOTAL_STEPS}
          stepTitle={stepTitles[currentStep - 1]}
        />
      </View>

      {/* Step Contents */}
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* ==================== BƯỚC 1: HỒ SƠ CƠ BẢN ==================== */}
          {currentStep === 1 && (
            <View style={styles.stepSection}>
              <Text style={styles.stepTitle}>Hãy cho HealthMate AI biết về bạn</Text>
              <Text style={styles.stepSubtitle}>
                Thông tin này giúp cá nhân hóa các đề xuất calo, bài tập và dinh dưỡng chuẩn xác.
              </Text>

              <Input
                label="Tên hiển thị"
                placeholder="Ví dụ: Minh Tuấn"
                value={name}
                onChangeText={(text) => {
                  setName(text);
                  if (nameError) setNameError('');
                }}
                error={nameError}
                leadingIcon={
                  <Ionicons name="person-outline" size={20} color={Colors.textSecondary} />
                }
              />

              <Input
                label="Độ tuổi"
                placeholder="Ví dụ: 26"
                value={age}
                onChangeText={(text) => {
                  setAge(text.replace(/[^0-9]/g, ''));
                  if (ageError) setAgeError('');
                }}
                error={ageError}
                keyboardType="numeric"
                maxLength={3}
                leadingIcon={
                  <Ionicons name="calendar-outline" size={20} color={Colors.textSecondary} />
                }
              />

              <Text style={styles.groupLabel}>Giới tính sinh học (Tùy chọn cho BMR/TDEE):</Text>
              <SelectionCard
                title="Nam"
                subtitle="Công thức BMR Mifflin-St Jeor cho nam"
                icon="male-outline"
                selected={gender === 'male'}
                onSelect={() => setGender('male')}
              />
              <SelectionCard
                title="Nữ"
                subtitle="Công thức BMR Mifflin-St Jeor cho nữ"
                icon="female-outline"
                selected={gender === 'female'}
                onSelect={() => setGender('female')}
              />
              <SelectionCard
                title="Khác / Bỏ qua"
                subtitle="Sử dụng giá trị tiêu chuẩn trung bình"
                icon="person-circle-outline"
                selected={gender === 'other'}
                onSelect={() => setGender('other')}
              />
            </View>
          )}

          {/* ==================== BƯỚC 2: CHỈ SỐ THỂ CHẤT ==================== */}
          {currentStep === 2 && (
            <View style={styles.stepSection}>
              <Text style={styles.stepTitle}>Chỉ số cơ thể của bạn</Text>
              <Text style={styles.stepSubtitle}>
                Dựa trên chiều cao và cân nặng, chúng tôi sẽ tính toán chỉ số khối cơ thể (BMI) của bạn.
              </Text>

              <View style={styles.inputsRow}>
                <View style={styles.inputCol}>
                  <Input
                    label="Chiều cao (cm)"
                    placeholder="175"
                    value={heightCm}
                    onChangeText={(text) => {
                      setHeightCm(text.replace(/[^0-9.]/g, ''));
                      if (heightError) setHeightError('');
                    }}
                    error={heightError}
                    keyboardType="numeric"
                    maxLength={5}
                  />
                </View>

                <View style={styles.inputCol}>
                  <Input
                    label="Cân nặng (kg)"
                    placeholder="68.5"
                    value={weightKg}
                    onChangeText={(text) => {
                      setWeightKg(text.replace(/[^0-9.]/g, ''));
                      if (weightError) setWeightError('');
                    }}
                    error={weightError}
                    keyboardType="numeric"
                    maxLength={5}
                  />
                </View>
              </View>

              <Input
                label="Cân nặng mục tiêu bạn mong muốn (kg)"
                placeholder="65.0"
                value={targetWeightKg}
                onChangeText={(text) => setTargetWeightKg(text.replace(/[^0-9.]/g, ''))}
                keyboardType="numeric"
                maxLength={5}
                hint="Dùng để lên lộ trình calo thâm hụt hoặc thặng dư an toàn"
              />

              {/* Realtime BMI Visualizer Widget */}
              {currentBmi > 0 && (
                <View style={[styles.bmiWidget, Shadows.card]}>
                  <View style={styles.bmiHeaderRow}>
                    <View>
                      <Text style={styles.bmiLabel}>Chỉ số BMI ước tính:</Text>
                      <Text style={styles.bmiNumber}>{currentBmi}</Text>
                    </View>
                    <Badge label={bmiInfo.status} variant="success" />
                  </View>

                  <Text style={styles.bmiDescription}>
                    {bmiInfo.status === 'Bình thường'
                      ? 'Tuyệt vời! Bạn đang ở ngưỡng cân nặng lý tưởng theo chuẩn thể trạng người châu Á.'
                      : bmiInfo.status === 'Thiếu cân'
                      ? 'Chỉ số ở mức nhẹ cân. Hãy chú trọng nạp đủ calo và dinh dưỡng cân bằng.'
                      : 'Chỉ số hơi cao. Một kế hoạch giảm mỡ khoa học sẽ giúp bạn lấy lại vóc dáng khỏe khoắn.'}
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* ==================== BƯỚC 3: MỨC ĐỘ VẬN ĐỘNG ==================== */}
          {currentStep === 3 && (
            <View style={styles.stepSection}>
              <Text style={styles.stepTitle}>Mức độ vận động thường ngày</Text>
              <Text style={styles.stepSubtitle}>
                Mức độ vận động là yếu tố chính quyết định tổng lượng calo tiêu hao hàng ngày (TDEE).
              </Text>

              <SelectionCard
                title="Ít vận động"
                subtitle="Chủ yếu ngồi làm việc văn phòng, ít hoặc không tập thể thao."
                icon="bed-outline"
                selected={activityLevel === 'sedentary'}
                onSelect={() => setActivityLevel('sedentary')}
                badge="1.2x BMR"
              />

              <SelectionCard
                title="Vận động nhẹ"
                subtitle="Đi bộ nhẹ nhàng, tập thể dục hoặc yoga 1 - 3 ngày/tuần."
                icon="walk-outline"
                selected={activityLevel === 'light'}
                onSelect={() => setActivityLevel('light')}
                badge="1.37x BMR"
              />

              <SelectionCard
                title="Vận động vừa phải"
                subtitle="Chạy bộ, tập gym, bơi lội hoặc chơi thể thao 3 - 5 ngày/tuần."
                icon="fitness-outline"
                selected={activityLevel === 'moderate'}
                onSelect={() => setActivityLevel('moderate')}
                badge="Phổ biến nhất"
              />

              <SelectionCard
                title="Rất năng động"
                subtitle="Tập luyện cường độ cao hoặc công việc lao động nặng 6 - 7 ngày/tuần."
                icon="flame-outline"
                selected={activityLevel === 'very_active'}
                onSelect={() => setActivityLevel('very_active')}
                badge="1.72x BMR"
              />
            </View>
          )}

          {/* ==================== BƯỚC 4: MỤC TIÊU SỨC KHỎE ==================== */}
          {currentStep === 4 && (
            <View style={styles.stepSection}>
              <Text style={styles.stepTitle}>Mục tiêu ưu tiên của bạn là gì?</Text>
              <Text style={styles.stepSubtitle}>
                HealthMate AI sẽ căn chỉnh tỷ lệ calo nạp vào và macro dinh dưỡng theo mục tiêu này.
              </Text>

              <SelectionCard
                title="Giảm mỡ & Giảm cân"
                subtitle="Thâm hụt calo lành mạnh 300 - 500 kcal/ngày, duy trì khối cơ."
                icon="trending-down-outline"
                selected={healthGoal === 'weight_loss'}
                onSelect={() => setHealthGoal('weight_loss')}
                badge="Khuyên dùng"
              />

              <SelectionCard
                title="Duy trì vóc dáng & Cân nặng"
                subtitle="Cân bằng năng lượng nạp và đốt, nâng cao sức bền thể lực."
                icon="shield-checkmark-outline"
                selected={healthGoal === 'maintenance'}
                onSelect={() => setHealthGoal('maintenance')}
              />

              <SelectionCard
                title="Tăng cơ & Tăng cân"
                subtitle="Tối ưu hấp thu đạm và thặng dư calo nhẹ cho người tập gym."
                icon="barbell-outline"
                selected={healthGoal === 'muscle_gain'}
                onSelect={() => setHealthGoal('muscle_gain')}
              />

              <SelectionCard
                title="Cải thiện sức khỏe dẻo dai"
                subtitle="Tăng cường sức bền tim mạch, giấc ngủ sâu và thói quen uống nước."
                icon="heart-outline"
                selected={healthGoal === 'endurance'}
                onSelect={() => setHealthGoal('endurance')}
              />
            </View>
          )}

          {/* ==================== BƯỚC 5: NGHỈ NGƠI & NƯỚC UỐNG ==================== */}
          {currentStep === 5 && (
            <View style={styles.stepSection}>
              <Text style={styles.stepTitle}>Thói quen nghỉ ngơi & Phục hồi</Text>
              <Text style={styles.stepSubtitle}>
                Giấc ngủ và lượng nước uống đủ là hai trụ cột quan trọng để cơ thể chuyển hóa năng lượng tốt nhất.
              </Text>

              <View style={styles.inputsRow}>
                <View style={styles.inputCol}>
                  <Input
                    label="Giờ đi ngủ dự kiến"
                    placeholder="23:00"
                    value={bedtime}
                    onChangeText={setBedtime}
                    leadingIcon={
                      <Ionicons name="moon-outline" size={18} color={Colors.sleep} />
                    }
                  />
                </View>

                <View style={styles.inputCol}>
                  <Input
                    label="Giờ thức dậy dự kiến"
                    placeholder="06:30"
                    value={wakeTime}
                    onChangeText={setWakeTime}
                    leadingIcon={
                      <Ionicons name="sunny-outline" size={18} color={Colors.warning} />
                    }
                  />
                </View>
              </View>

              {/* Water Target Selector */}
              <Text style={styles.groupLabel}>Mục tiêu nước uống hàng ngày:</Text>
              <View style={styles.waterButtonsRow}>
                {[2000, 2500, 3000].map((amount) => {
                  const isSelected = dailyWaterTargetMl === amount;
                  return (
                    <TouchableOpacity
                      key={amount}
                      activeOpacity={0.8}
                      onPress={() => setDailyWaterTargetMl(amount)}
                      style={[
                        styles.waterOptionBtn,
                        isSelected ? styles.waterOptionActive : styles.waterOptionInactive,
                      ]}>
                      <Ionicons
                        name="water"
                        size={16}
                        color={isSelected ? '#FFFFFF' : Colors.water}
                      />
                      <Text
                        style={[
                          styles.waterOptionText,
                          isSelected ? styles.waterTextActive : styles.waterTextInactive,
                        ]}>
                        {(amount / 1000).toFixed(1)} Lít
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Summary Showcase Card */}
              <View style={[styles.readySummaryCard, Shadows.card]}>
                <View style={styles.readyHeader}>
                  <Ionicons name="sparkles" size={20} color={Colors.primary} />
                  <Text style={styles.readyTitle}>Hồ sơ đã sẵn sàng!</Text>
                </View>
                <Text style={styles.readyText}>
                  HealthMate AI đã tổng hợp các chỉ số của bạn và sẵn sàng đồng hành quản lý dinh dưỡng, năng lượng và vận động mỗi ngày.
                </Text>
              </View>
            </View>
          )}

          <View style={styles.bottomSpacer} />
        </ScrollView>

        {/* Bottom CTA Floating Bar */}
        <View style={styles.bottomBar}>
          <Button
            title={awaitingProfile ? 'Lỗi tải hồ sơ. Thử lại' :
              currentStep === TOTAL_STEPS ? submitError ?? 'Hoàn tất & Bắt đầu' : 'Tiếp tục'}
            onPress={() => { void handleNext(); }}
            loading={submitting || healthProfileSaving || (awaitingProfile && !healthProfileLoadError)}
            variant="primary"
            size="lg"
            fullWidth
            icon={
              <Ionicons
                name={currentStep === TOTAL_STEPS ? 'checkmark' : 'arrow-forward'}
                size={18}
                color="#FFFFFF"
              />
            }
            iconPosition="right"
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs + 2,
  },
  navButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.secondary,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: BorderRadius.round,
    gap: 4,
  },
  brandBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  skipButton: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  skipButtonText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  stepperWrap: {
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.xs,
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xl,
  },
  stepSection: {
    marginTop: Spacing.xs,
  },
  stepTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 4,
    lineHeight: 28,
  },
  stepSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
    marginBottom: Spacing.lg,
  },
  groupLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginTop: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  inputsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  inputCol: {
    flex: 1,
  },
  bmiWidget: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    marginTop: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  bmiHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  bmiLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  bmiNumber: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.primary,
  },
  bmiDescription: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginTop: 4,
  },
  waterButtonsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  waterOptionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    gap: 6,
    borderWidth: 1.5,
  },
  waterOptionActive: {
    backgroundColor: Colors.water,
    borderColor: Colors.water,
  },
  waterOptionInactive: {
    backgroundColor: '#FFFFFF',
    borderColor: Colors.border,
  },
  waterOptionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  waterTextActive: {
    color: '#FFFFFF',
  },
  waterTextInactive: {
    color: Colors.textPrimary,
  },
  readySummaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    borderWidth: 1.5,
    borderColor: Colors.secondaryDark,
    marginTop: Spacing.xs,
  },
  readyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  readyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  readyText: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  bottomSpacer: {
    height: 90,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    ...Shadows.card,
  },
});
