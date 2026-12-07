import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';

interface AiInsightBannerProps {
  onAskAi: () => void;
  insightText?: string;
}

export const AiInsightBanner: React.FC<AiInsightBannerProps> = ({
  onAskAi,
  insightText = 'Bạn đã đạt 84% số bước chân hôm nay! Uống thêm 1 ly nước ấm và đi bộ nhẹ 15 phút để hoàn thành mục tiêu 10,000 bước nhé.',
}) => {
  return (
    <View style={[styles.container, Shadows.card]}>
      <View style={styles.topRow}>
        <View style={styles.badge}>
          <Ionicons name="sparkles" size={13} color={Colors.primary} />
          <Text style={styles.badgeText}>Gợi ý từ HealthMate AI</Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={onAskAi}
          style={styles.chatButton}>
          <Text style={styles.chatButtonText}>Trò chuyện</Text>
          <Ionicons name="arrow-forward" size={13} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      <Text style={styles.insightText}>{insightText}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.md + 2,
    borderWidth: 1.5,
    borderColor: Colors.secondaryDark,
    marginBottom: Spacing.lg,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.secondary,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.round,
    gap: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  chatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  chatButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
  },
  insightText: {
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textPrimary,
  },
});

