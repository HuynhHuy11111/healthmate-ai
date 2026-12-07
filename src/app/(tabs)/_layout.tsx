import React from 'react';
import { Tabs } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { useAuth } from '@/context/AuthContext';

export default function TabLayout() {
  const { isAuthenticated, isGuest } = useAuth();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.tabIconDefault,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabBarLabel,
        tabBarItemStyle: styles.tabBarItem,
      }}>
      {/* 1. Trang chủ */}
      <Tabs.Screen
        name="index"
        options={{
          title: 'Trang chủ',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={22}
              color={String(color)}
            />
          ),
        }}
      />

      {/* 2. Dinh dưỡng */}
      <Tabs.Screen
        name="nutrition"
        options={{
          title: 'Dinh dưỡng',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'restaurant' : 'restaurant-outline'}
              size={22}
              color={String(color)}
            />
          ),
        }}
      />

      {/* 3. Hoạt động */}
      <Tabs.Screen
        name="activity"
        options={{
          title: 'Hoạt động',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'fitness' : 'fitness-outline'}
              size={22}
              color={String(color)}
            />
          ),
        }}
      />

      {/* 4. AI Chatbot */}
      <Tabs.Screen
        name="chat"
        options={{
          title: 'AI Chatbot',
          tabBarIcon: ({ color, focused }) => (
            <View style={focused ? styles.aiActiveBadge : styles.aiInactiveBadge}>
              <Ionicons
                name={focused ? 'sparkles' : 'sparkles-outline'}
                size={22}
                color={focused ? Colors.primaryDark : String(color)}
              />
            </View>
          ),
        }}
      />

      {/* 5. Cá nhân */}
      <Tabs.Protected guard={isAuthenticated || isGuest} redirectTo="/(tabs)">
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Cá nhân',
            tabBarIcon: ({ color, focused }) => (
              <Ionicons
                name={focused ? 'person' : 'person-outline'}
                size={22}
                color={String(color)}
              />
            ),
          }}
        />
      </Tabs.Protected>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    height: Platform.OS === 'ios' ? 88 : 68,
    paddingTop: Spacing.xs + 2,
    paddingBottom: Platform.OS === 'ios' ? 28 : Spacing.sm,
    ...Shadows.subtle,
  },
  tabBarLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  tabBarItem: {
    paddingVertical: 2,
  },
  aiActiveBadge: {
    backgroundColor: Colors.secondary,
    padding: 3,
    borderRadius: BorderRadius.round,
  },
  aiInactiveBadge: {
    padding: 3,
  },
});
