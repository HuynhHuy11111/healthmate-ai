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
import { Checkbox } from '@/components/ui/Checkbox';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/apiClient';
import { TokenStorageError } from '@/services/tokenStorage';

const getLoginErrorMessage = (error: unknown): string => {
  if (error instanceof TokenStorageError) {
    return 'Không thể lưu phiên đăng nhập an toàn trên thiết bị.';
  }

  if (error instanceof ApiError) {
    if (error.kind === 'network') {
      return 'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối mạng.';
    }

    if (error.kind === 'invalid-response') {
      return 'Phản hồi từ máy chủ không hợp lệ. Vui lòng thử lại sau.';
    }

    switch (error.status) {
      case 400:
        return 'Thông tin đăng nhập chưa hợp lệ.';
      case 401:
        return 'Email hoặc mật khẩu không chính xác.';
      case 429:
        return 'Quá nhiều lần thử đăng nhập. Vui lòng chờ rồi thử lại.';
      default:
        return 'Lỗi máy chủ. Vui lòng thử lại sau.';
    }
  }

  return 'Không thể đăng nhập. Vui lòng thử lại sau.';
};

export default function LoginScreen() {
  const router = useRouter();
  const {
    loginWithApi,
    continueAsGuest,
    isGuest,
    rememberMe,
    setRememberMe,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Errors state
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [generalError, setGeneralError] = useState('');

  const validate = (): boolean => {
    let isValid = true;
    setEmailError('');
    setPasswordError('');
    setGeneralError('');

    const emailTrim = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailTrim) {
      setEmailError('Vui lòng nhập địa chỉ email.');
      isValid = false;
    } else if (!emailRegex.test(emailTrim)) {
      setEmailError('Định dạng email không hợp lệ (Ví dụ: user@example.com).');
      isValid = false;
    }

    if (!password) {
      setPasswordError('Vui lòng nhập mật khẩu.');
      isValid = false;
    } else if (password.length < 6) {
      setPasswordError('Mật khẩu phải có ít nhất 6 ký tự.');
      isValid = false;
    }

    return isValid;
  };

  const handleLogin = async () => {
    if (loading) return;
    if (!validate()) return;

    setLoading(true);
    try {
      await loginWithApi({
        email: email.trim().toLowerCase(),
        password,
      });
    } catch (error: unknown) {
      setGeneralError(getLoginErrorMessage(error));
    } finally {
      setLoading(false);
    }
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
          {/* Top Back / Header */}
          <View style={styles.topNavRow}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                if (isGuest && router.canGoBack()) {
                  router.back();
                  return;
                }

                router.replace('/(auth)/welcome');
              }}
              style={styles.backBtn}>
              <Ionicons name="arrow-back" size={20} color={Colors.textPrimary} />
            </TouchableOpacity>

            <View style={styles.brandBadge}>
              <Ionicons name="heart" size={14} color={Colors.primary} />
              <Text style={styles.brandBadgeText}>HealthMate AI</Text>
            </View>
          </View>

          {/* Screen Title */}
          <View style={styles.headerTitleWrap}>
            <Text style={styles.screenTitle}>Đăng nhập</Text>
            <Text style={styles.screenSubtitle}>
              Chào mừng bạn trở lại! Hãy đăng nhập để tiếp tục theo dõi mục tiêu sức khỏe hôm nay.
            </Text>
          </View>

          {/* Demo Mode Notice */}
          <View style={[styles.demoNoticeCard, Shadows.subtle]}>
            <View style={styles.demoNoticeHeader}>
              <Ionicons name="information-circle-outline" size={16} color={Colors.primary} />
              <Text style={styles.demoNoticeTitle}>Đăng nhập an toàn</Text>
            </View>
            <Text style={styles.demoNoticeText}>
              Sử dụng tài khoản HealthMate AI đã đăng ký để tiếp tục.
            </Text>
          </View>

          {generalError ? (
            <View style={styles.generalErrorBox}>
              <Ionicons name="alert-circle" size={16} color={Colors.error} />
              <Text style={styles.generalErrorText}>{generalError}</Text>
            </View>
          ) : null}

          {/* Form */}
          <View style={styles.form}>
            <Input
              label="Địa chỉ Email"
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

            <Input
              label="Mật khẩu"
              placeholder="Nhập mật khẩu (tối thiểu 6 ký tự)"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (passwordError) setPasswordError('');
              }}
              error={passwordError}
              secureTextEntry={!showPassword}
              leadingIcon={
                <Ionicons name="lock-closed-outline" size={20} color={Colors.textSecondary} />
              }
              trailingIcon={
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setShowPassword((prev) => !prev)}>
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={Colors.textSecondary}
                  />
                </TouchableOpacity>
              }
            />

            {/* Remember Me and Forgot Password Row */}
            <View style={styles.optionsRow}>
              <Checkbox
                checked={rememberMe}
                onToggle={() => setRememberMe(!rememberMe)}
                label="Ghi nhớ đăng nhập"
                style={styles.rememberCheckbox}
              />

              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => router.push('/(auth)/forgot-password')}
                style={styles.forgotPassBtn}>
                <Text style={styles.forgotPassText}>Quên mật khẩu?</Text>
              </TouchableOpacity>
            </View>

            <Button
              title="Đăng nhập"
              onPress={handleLogin}
              variant="primary"
              size="lg"
              loading={loading}
              fullWidth
              style={styles.submitBtn}
            />

            <Button
              title="Trải nghiệm nhanh (Khách)"
              onPress={() => {
                void continueAsGuest()
                  .then(() => router.replace('/(tabs)'))
                  .catch(() => {});
              }}
              variant="secondary"
              size="md"
              disabled={loading}
              fullWidth
            />
          </View>

          {/* Footer */}
          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Chưa có tài khoản?</Text>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => router.push('/(auth)/register')}>
              <Text style={styles.registerLink}> Đăng ký ngay</Text>
            </TouchableOpacity>
          </View>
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
  topNavRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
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
  headerTitleWrap: {
    marginBottom: Spacing.lg,
  },
  screenTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  screenSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  demoNoticeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.secondaryDark,
    marginBottom: Spacing.lg,
  },
  demoNoticeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  demoNoticeTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  demoNoticeText: {
    fontSize: 11,
    color: Colors.textSecondary,
    lineHeight: 16,
    marginBottom: Spacing.xs + 2,
  },
  fillDemoBtn: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.secondary,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  fillDemoText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  generalErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FDEDEC',
    padding: Spacing.sm + 2,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.md,
    gap: 6,
  },
  generalErrorText: {
    fontSize: 12,
    color: Colors.error,
    flex: 1,
  },
  form: {
    marginBottom: Spacing.lg,
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  rememberCheckbox: {
    flex: 1,
  },
  forgotPassBtn: {
    paddingVertical: 4,
    paddingLeft: Spacing.sm,
  },
  forgotPassText: {
    fontSize: 12,
    color: Colors.primary,
    fontWeight: '600',
  },
  submitBtn: {
    marginBottom: Spacing.sm + 2,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: Spacing.md,
  },
  footerText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  registerLink: {
    fontSize: 13,
    color: Colors.primary,
    fontWeight: '700',
  },
});
