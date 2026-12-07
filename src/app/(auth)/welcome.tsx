import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';

export default function WelcomeScreen() {
  const router = useRouter();
  const { continueAsGuest } = useAuth();

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Brand Header */}
        <View style={styles.brandRow}>
          <View style={[styles.brandBadge, Shadows.subtle]}>
            <Ionicons name="sparkles" size={16} color={Colors.primary} />
            <Text style={styles.brandBadgeText}>AI Health Companion</Text>
          </View>
        </View>

        {/* Hero Visual Illustration */}
        <View style={styles.heroSection}>
          <View style={styles.outerGlowRing}>
            <View style={styles.innerGlowRing}>
              <View style={styles.iconCenter}>
                <Ionicons name="heart" size={54} color={Colors.primary} />
              </View>
            </View>

            {/* Orbiting Floating Badges */}
            <View style={[styles.orbitBadge, styles.orbitBadgeNutrition, Shadows.subtle]}>
              <Ionicons name="restaurant" size={14} color={Colors.warning} />
              <Text style={styles.orbitBadgeText}>Dinh dưỡng</Text>
            </View>

            <View style={[styles.orbitBadge, styles.orbitBadgeActivity, Shadows.subtle]}>
              <Ionicons name="fitness" size={14} color={Colors.activity} />
              <Text style={styles.orbitBadgeText}>10,000 bước</Text>
            </View>

            <View style={[styles.orbitBadge, styles.orbitBadgeWater, Shadows.subtle]}>
              <Ionicons name="water" size={14} color={Colors.water} />
              <Text style={styles.orbitBadgeText}>Uống nước</Text>
            </View>
          </View>
        </View>

        {/* Title and Value Proposition */}
        <View style={styles.textSection}>
          <Text style={styles.appName}>HealthMate AI</Text>
          <Text style={styles.tagline}>
            Chăm sóc & Quản lý sức khỏe thông minh cho người Việt
          </Text>
          <Text style={styles.description}>
            Cân bằng dinh dưỡng, quản lý calo chính xác, theo dõi vận động linh hoạt và nhận tư vấn 24/7 từ trợ lý AI dựa trên hồ sơ thể trạng của riêng bạn.
          </Text>
        </View>

        {/* Feature Highlights */}
        <View style={styles.featureHighlights}>
          <View style={styles.featureItem}>
            <View style={styles.featureCheck}>
              <Ionicons name="checkmark" size={12} color={Colors.primary} />
            </View>
            <Text style={styles.featureText}>Kiểm soát calo & tỷ lệ Macro Đạm - Đường - Béo</Text>
          </View>

          <View style={styles.featureItem}>
            <View style={styles.featureCheck}>
              <Ionicons name="checkmark" size={12} color={Colors.primary} />
            </View>
            <Text style={styles.featureText}>Kế hoạch vận động & thói quen nghỉ ngơi khoa học</Text>
          </View>

          <View style={styles.featureItem}>
            <View style={styles.featureCheck}>
              <Ionicons name="checkmark" size={12} color={Colors.primary} />
            </View>
            <Text style={styles.featureText}>Trợ lý AI phân tích và khuyến nghị theo thời gian thực</Text>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionSection}>
          <Button
            title="Bắt đầu ngay"
            onPress={() => {
              void continueAsGuest()
                .then(() => router.push('/onboarding'))
                .catch(() => {});
            }}
            variant="primary"
            size="lg"
            fullWidth
            icon={<Ionicons name="arrow-forward" size={18} color="#FFFFFF" />}
            iconPosition="right"
            style={styles.primaryBtn}
          />

          <Button
            title="Đã có tài khoản? Đăng nhập"
            onPress={() => router.push('/(auth)/login')}
            variant="outline"
            size="md"
            fullWidth
            style={styles.loginBtn}
          />

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => {
              void continueAsGuest()
                .then(() => router.replace('/(tabs)'))
                .catch(() => {});
            }}
            style={styles.guestLink}>
            <Text style={styles.guestText}>Trải nghiệm nhanh không cần tài khoản</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  brandRow: {
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.secondary,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: BorderRadius.round,
    gap: 6,
  },
  brandBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  heroSection: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.md,
    height: 220,
  },
  outerGlowRing: {
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(217, 243, 232, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  innerGlowRing: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCenter: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
  },
  orbitBadge: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: BorderRadius.round,
    gap: 4,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  orbitBadgeNutrition: {
    top: 6,
    right: -10,
  },
  orbitBadgeActivity: {
    bottom: 20,
    left: -20,
  },
  orbitBadgeWater: {
    bottom: -6,
    right: 10,
  },
  orbitBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  textSection: {
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  appName: {
    fontSize: 30,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  tagline: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.primary,
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  description: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 320,
  },
  featureHighlights: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: Spacing.xl,
    gap: Spacing.sm,
    ...Shadows.subtle,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  featureCheck: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    fontSize: 12,
    color: Colors.textPrimary,
    fontWeight: '500',
    flex: 1,
  },
  actionSection: {
    gap: Spacing.sm + 2,
  },
  primaryBtn: {},
  loginBtn: {
    backgroundColor: '#FFFFFF',
  },
  guestLink: {
    alignItems: 'center',
    paddingVertical: Spacing.sm,
  },
  guestText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});

