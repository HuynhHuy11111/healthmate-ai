import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/apiClient';
import { TokenStorageError } from '@/services/tokenStorage';

const getUtf8ByteLength = (value: string): number => {
  let byteLength = 0;

  for (const character of value) {
    const codePoint = character.codePointAt(0);

    if (codePoint === undefined) continue;
    if (codePoint <= 0x7f) byteLength += 1;
    else if (codePoint <= 0x7ff) byteLength += 2;
    else if (codePoint <= 0xffff) byteLength += 3;
    else byteLength += 4;
  }

  return byteLength;
};

const getRegisterErrorMessage = (error: unknown): string => {
  if (error instanceof TokenStorageError) {
    return 'Tài khoản đã được tạo nhưng không thể lưu phiên đăng nhập an toàn. Vui lòng đăng nhập lại.';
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
        return 'Thông tin đăng ký chưa hợp lệ.';
      case 409:
        return 'Email này đã được sử dụng.';
      case 429:
        return 'Quá nhiều yêu cầu đăng ký. Vui lòng chờ rồi thử lại.';
      default:
        return 'Lỗi máy chủ. Vui lòng thử lại sau.';
    }
  }

  return 'Không thể đăng ký. Vui lòng thử lại sau.';
};

export default function RegisterScreen() {
  const router = useRouter();
  const { registerWithApi } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Field specific errors
  const [fullNameError, setFullNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');
  const [termsError, setTermsError] = useState('');
  const [generalError, setGeneralError] = useState('');

  const validate = (): boolean => {
    let isValid = true;
    setFullNameError('');
    setEmailError('');
    setPasswordError('');
    setConfirmPasswordError('');
    setTermsError('');
    setGeneralError('');

    if (!fullName.trim()) {
      setFullNameError('Vui lòng nhập họ và tên của bạn.');
      isValid = false;
    } else if (fullName.trim().length < 2) {
      setFullNameError('Họ tên quá ngắn.');
      isValid = false;
    }

    const emailTrim = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailTrim) {
      setEmailError('Vui lòng nhập địa chỉ email.');
      isValid = false;
    } else if (!emailRegex.test(emailTrim)) {
      setEmailError('Định dạng email không hợp lệ (Ví dụ: name@example.com).');
      isValid = false;
    }

    if (!password) {
      setPasswordError('Vui lòng nhập mật khẩu.');
      isValid = false;
    } else if (password.length < 8) {
      setPasswordError('Mật khẩu phải có ít nhất 8 ký tự.');
      isValid = false;
    } else if (getUtf8ByteLength(password) > 72) {
      setPasswordError('Mật khẩu không được vượt quá 72 bytes UTF-8.');
      isValid = false;
    }

    if (!confirmPassword) {
      setConfirmPasswordError('Vui lòng xác nhận lại mật khẩu.');
      isValid = false;
    } else if (password !== confirmPassword) {
      setConfirmPasswordError('Mật khẩu xác nhận không trùng khớp.');
      isValid = false;
    }

    if (!agreeTerms) {
      setTermsError('Bạn cần đồng ý với Điều khoản & Chính sách để tiếp tục.');
      isValid = false;
    }

    return isValid;
  };

  const handleRegister = async () => {
    if (loading) return;
    if (!validate()) return;

    setLoading(true);
    try {
      await registerWithApi({
        name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
    } catch (error: unknown) {
      setGeneralError(getRegisterErrorMessage(error));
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
          {/* Top Nav */}
          <View style={styles.topNavRow}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => router.back()}
              style={styles.backBtn}>
              <Ionicons name="arrow-back" size={20} color={Colors.textPrimary} />
            </TouchableOpacity>

            <View style={styles.brandBadge}>
              <Ionicons name="sparkles" size={14} color={Colors.primary} />
              <Text style={styles.brandBadgeText}>Tạo tài khoản</Text>
            </View>
          </View>

          {/* Titles */}
          <Text style={styles.screenTitle}>Bắt đầu hành trình mới</Text>
          <Text style={styles.screenSubtitle}>
            Tạo tài khoản HealthMate AI để theo dõi dinh dưỡng, vận động và nhận tư vấn sức khỏe cá nhân hóa.
          </Text>

          {generalError ? (
            <View style={styles.generalErrorBox}>
              <Ionicons name="alert-circle" size={16} color={Colors.error} />
              <Text style={styles.generalErrorText}>{generalError}</Text>
            </View>
          ) : null}

          {/* Form */}
          <View style={styles.form}>
            <Input
              label="Họ và tên"
              placeholder="Ví dụ: Nguyễn Minh Tuấn"
              value={fullName}
              onChangeText={(text) => {
                setFullName(text);
                if (fullNameError) setFullNameError('');
              }}
              error={fullNameError}
              leadingIcon={
                <Ionicons name="person-outline" size={20} color={Colors.textSecondary} />
              }
            />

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
              placeholder="Tối thiểu 8 ký tự"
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

            <Input
              label="Xác nhận mật khẩu"
              placeholder="Nhập lại mật khẩu phía trên"
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                if (confirmPasswordError) setConfirmPasswordError('');
              }}
              error={confirmPasswordError}
              secureTextEntry={!showPassword}
              leadingIcon={
                <Ionicons name="checkmark-circle-outline" size={20} color={Colors.textSecondary} />
              }
            />

            {/* Terms and Conditions */}
            <Checkbox
              checked={agreeTerms}
              onToggle={() => {
                setAgreeTerms(!agreeTerms);
                if (termsError) setTermsError('');
              }}
              error={termsError}
              label={
                <Text style={styles.termsText}>
                  Tôi đồng ý với{' '}
                  <Text
                    style={styles.termsHighlight}
                    onPress={() => Alert.alert('Điều khoản dịch vụ', 'Bản mô phỏng Điều khoản dịch vụ của HealthMate AI.')}>
                    Điều khoản dịch vụ
                  </Text>{' '}
                  &{' '}
                  <Text
                    style={styles.termsHighlight}
                    onPress={() => Alert.alert('Quyền riêng tư', 'Bản mô phỏng Chính sách bảo mật của HealthMate AI.')}>
                    Chính sách quyền riêng tư
                  </Text>
                </Text>
              }
              style={styles.termsWrapper}
            />

            <Button
              title="Đăng ký tài khoản"
              onPress={handleRegister}
              variant="primary"
              size="lg"
              loading={loading}
              fullWidth
              style={styles.submitBtn}
            />
          </View>

          {/* Footer */}
          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Đã có tài khoản?</Text>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => router.push('/(auth)/login')}>
              <Text style={styles.loginLink}> Đăng nhập</Text>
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
    marginBottom: Spacing.md,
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
    marginBottom: Spacing.lg,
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
  termsWrapper: {
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  termsText: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  termsHighlight: {
    color: Colors.primary,
    fontWeight: '600',
  },
  submitBtn: {
    marginTop: Spacing.xs,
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
  loginLink: {
    fontSize: 13,
    color: Colors.primary,
    fontWeight: '700',
  },
});
