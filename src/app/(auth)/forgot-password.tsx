import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const validate = (): boolean => {
    setEmailError('');
    const emailTrim = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailTrim) {
      setEmailError('Vui lòng nhập địa chỉ email đã đăng ký.');
      return false;
    }
    if (!emailRegex.test(emailTrim)) {
      setEmailError('Định dạng email không hợp lệ.');
      return false;
    }
    return true;
  };

  const handleSendReset = () => {
    if (!validate()) return;

    setLoading(false);
    setEmailError('Chức năng khôi phục mật khẩu chưa được hỗ trợ.');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* Top Nav */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => router.back()}
            style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={Colors.textPrimary} />
          </TouchableOpacity>

          {!isSubmitted ? (
            /* Form nhập Email */
            <View>
              <View style={styles.iconCircle}>
                <Ionicons name="key-outline" size={32} color={Colors.primary} />
              </View>

              <Text style={styles.screenTitle}>Khôi phục mật khẩu</Text>
              <Text style={styles.screenSubtitle}>
                Nhập địa chỉ email liên kết với tài khoản HealthMate AI. Chúng tôi sẽ gửi hướng dẫn đặt lại mật khẩu cho bạn.
              </Text>

              <View style={styles.form}>
                <Input
                  label="Email của bạn"
                  placeholder="nhap.email@example.com"
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);
                    if (emailError) setEmailError('');
                  }}
                  error={emailError}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  leadingIcon={
                    <Ionicons name="mail-outline" size={20} color={Colors.textSecondary} />
                  }
                />

                <Button
                  title="Gửi liên kết khôi phục"
                  onPress={handleSendReset}
                  variant="primary"
                  size="lg"
                  loading={loading}
                  fullWidth
                  style={styles.submitBtn}
                />

                <Button
                  title="Quay lại Đăng nhập"
                  onPress={() => router.push('/(auth)/login')}
                  variant="ghost"
                  size="md"
                  fullWidth
                />
              </View>
            </View>
          ) : (
            /* Trạng thái gửi mô phỏng thành công */
            <View style={styles.successContainer}>
              <View style={[styles.successCard, Shadows.card]}>
                <View style={styles.successIconCircle}>
                  <Ionicons name="mail-open-outline" size={40} color={Colors.primary} />
                </View>

                <Text style={styles.successTitle}>Đã gửi hướng dẫn!</Text>
                <Text style={styles.successDescription}>
                  Một email khôi phục mật khẩu mô phỏng đã được gửi đến:
                </Text>
                <Text style={styles.emailHighlighted}>{email}</Text>

                <View style={styles.simulationBox}>
                  <View style={styles.simulationHeader}>
                    <Ionicons name="sparkles" size={14} color={Colors.primary} />
                    <Text style={styles.simulationBadge}>Mô phỏng Demo</Text>
                  </View>
                  <Text style={styles.simulationCode}>Mã xác thực của bạn: 886-999</Text>
                  <Text style={styles.simulationNote}>
                    Trong giai đoạn frontend UI/UX, bạn có thể quay lại đăng nhập với mật khẩu demo.
                  </Text>
                </View>

                <Button
                  title="Quay lại Đăng nhập ngay"
                  onPress={() => router.replace('/(auth)/login')}
                  variant="primary"
                  size="lg"
                  fullWidth
                  style={styles.backToLoginBtn}
                />

                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setIsSubmitted(false)}
                  style={styles.retryBtn}>
                  <Text style={styles.retryText}>Thử lại với email khác</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xxl,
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
    marginBottom: Spacing.lg,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  screenSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
    marginBottom: Spacing.xl,
  },
  form: {
    marginBottom: Spacing.lg,
  },
  submitBtn: {
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  successContainer: {
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  successCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xxl,
    padding: Spacing.xl,
    alignItems: 'center',
    width: '100%',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  successIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  successDescription: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  emailHighlighted: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
    marginTop: 4,
    marginBottom: Spacing.lg,
    textAlign: 'center',
  },
  simulationBox: {
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    width: '100%',
    borderWidth: 1,
    borderColor: Colors.secondaryDark,
    marginBottom: Spacing.xl,
    alignItems: 'center',
  },
  simulationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 6,
  },
  simulationBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  simulationCode: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: 2,
    marginBottom: 4,
  },
  simulationNote: {
    fontSize: 11,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 15,
  },
  backToLoginBtn: {
    marginBottom: Spacing.sm,
  },
  retryBtn: {
    paddingVertical: Spacing.xs,
  },
  retryText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
});

