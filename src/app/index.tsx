import { Redirect } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { useHealth } from '@/context/HealthContext';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/theme/colors';
import { Spacing } from '@/theme/spacing';

export default function Index() {
  const { status, isGuest } = useAuth();
  const {
    hasLoadedHealthProfile,
    healthProfile,
    healthProfileLoadError,
    refreshHealthProfile,
  } = useHealth();

  if (status === 'initializing' || status === 'error') return null;
  if (isGuest) return <Redirect href="/(tabs)" />;
  if (status === 'unauthenticated') return <Redirect href="/(auth)/welcome" />;

  if (hasLoadedHealthProfile) {
    return <Redirect href={healthProfile === null ? '/onboarding' : '/(tabs)'} />;
  }

  return healthProfileLoadError ? (
    <View style={styles.centeredState}>
      <Text style={styles.message}>Không thể tải hồ sơ sức khỏe. Vui lòng thử lại.</Text>
      <Button title="Thử lại" onPress={() => { void refreshHealthProfile(); }} />
    </View>
  ) : (
    <View style={styles.centeredState}>
      <ActivityIndicator size="large" color={Colors.primary} />
      <Text style={styles.message}>Đang tải hồ sơ sức khỏe...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  message: {
    fontSize: 16,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
