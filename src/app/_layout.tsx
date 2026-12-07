import React from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { HealthProvider, useHealth } from '@/context/HealthContext';
import { checkApiHealth } from '@/services/health.service';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/theme/colors';
import { Spacing } from '@/theme/spacing';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  React.useEffect(() => {
    if (__DEV__) {
      void checkApiHealth()
        .then(() => {
          console.info('[API] Health check successful');
        })
        .catch((error: unknown) => {
          const message = error instanceof Error ? error.message : 'Unknown connection error';
          console.warn(`[API] Health check failed: ${message}`);
        });
    }
  }, []);

  return (
    <AuthProvider>
      <HealthProvider>
        <RootNavigator />
      </HealthProvider>
    </AuthProvider>
  );
}

function RootNavigator() {
  const {
    status,
    isAuthenticated,
    isGuest,
    authError,
    retryRestoreSession,
  } = useAuth();
  const { hasLoadedHealthProfile, healthProfile } = useHealth();

  React.useEffect(() => {
    if (status !== 'initializing') {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [status]);

  if (status === 'initializing') {
    return (
      <View style={styles.centeredState}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.stateMessage}>Đang khôi phục phiên đăng nhập...</Text>
      </View>
    );
  }

  if (status === 'error') {
    return (
      <View style={styles.centeredState}>
        <Text style={styles.errorTitle}>Không thể khôi phục phiên đăng nhập</Text>
        <Text style={styles.stateMessage}>
          {authError ?? 'Vui lòng kiểm tra kết nối và thử lại.'}
        </Text>
        <Button
          title="Thử lại"
          onPress={() => {
            void retryRestoreSession();
          }}
          variant="primary"
        />
      </View>
    );
  }

  const hasAccountProfile =
    isAuthenticated && hasLoadedHealthProfile && healthProfile !== null;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade',
      }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />

      <Stack.Protected guard={isGuest || hasAccountProfile}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="meal/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="sleep/index" options={{ headerShown: false }} />
        <Stack.Screen name="statistics" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={isGuest || (isAuthenticated && !hasAccountProfile)}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    backgroundColor: Colors.background,
    gap: Spacing.md,
  },
  errorTitle: {
    color: Colors.textPrimary,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  stateMessage: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
