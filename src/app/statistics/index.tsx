import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { mockStatisticsData } from '@/data/mockStatistics';
import { TimeFilter } from '@/types/statistics';
import { formatNumber } from '@/utils/formatters';

const filters = [
  { key: 'day', label: 'Hôm nay' },
  { key: 'week', label: '7 ngày qua' },
  { key: 'month', label: 'Tháng này' },
] as const;

export default function StatisticsScreen() {
  const router = useRouter();
  const [activeFilter, setActiveFilter] = useState<TimeFilter>('week');

  const stats = mockStatisticsData[activeFilter];

  const maxCalorie = Math.max(
    ...stats.calorieTrend.map((c) => Math.max(c.consumed, c.burned)),
    2000
  );
  const maxSteps = Math.max(...stats.activityTrend.map((a) => a.steps), 12000);
  const maxSleep = 10;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.back()}
          style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Báo cáo & Thống kê</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}>
        {/* Time Filter Segmented Control */}
        <View style={styles.filterSegment}>
          {filters.map((f) => {
            const isSelected = activeFilter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                activeOpacity={0.8}
                onPress={() => setActiveFilter(f.key)}
                style={[
                  styles.filterBtn,
                  isSelected && styles.filterBtnActive,
                ]}>
                <Text
                  style={[
                    styles.filterText,
                    isSelected && styles.filterTextActive,
                  ]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Top Summary KPI Cards */}
        <View style={styles.summaryGrid}>
          <View style={[styles.kpiCard, Shadows.subtle]}>
            <View style={styles.kpiTop}>
              <Ionicons name="scale-outline" size={16} color={Colors.primary} />
              <Text style={styles.kpiLabel}>Cân nặng</Text>
            </View>
            <Text style={styles.kpiVal}>{stats.summary.currentWeight} kg</Text>
            <Text style={styles.kpiTrend}>
              {stats.summary.weightChange < 0
                ? `${stats.summary.weightChange} kg (Giảm)`
                : 'Duy trì ổn định'}
            </Text>
          </View>

          <View style={[styles.kpiCard, Shadows.subtle]}>
            <View style={styles.kpiTop}>
              <Ionicons name="flame-outline" size={16} color={Colors.calories} />
              <Text style={styles.kpiLabel}>Calo trung bình</Text>
            </View>
            <Text style={styles.kpiVal}>{formatNumber(stats.summary.avgCalories)}</Text>
            <Text style={styles.kpiSub}>kcal/ngày</Text>
          </View>
        </View>

        <View style={styles.summaryGrid}>
          <View style={[styles.kpiCard, Shadows.subtle]}>
            <View style={styles.kpiTop}>
              <Ionicons name="footsteps-outline" size={16} color={Colors.activity} />
              <Text style={styles.kpiLabel}>Bước chân TB</Text>
            </View>
            <Text style={styles.kpiVal}>{formatNumber(stats.summary.avgSteps)}</Text>
            <Text style={styles.kpiSub}>bước/ngày</Text>
          </View>

          <View style={[styles.kpiCard, Shadows.subtle]}>
            <View style={styles.kpiTop}>
              <Ionicons name="moon-outline" size={16} color={Colors.sleep} />
              <Text style={styles.kpiLabel}>Giấc ngủ TB</Text>
            </View>
            <Text style={styles.kpiVal}>{stats.summary.avgSleepHours} giờ</Text>
            <Text style={styles.kpiSub}>mỗi đêm</Text>
          </View>
        </View>

        {/* 1. Biểu đồ Cân nặng */}
        <View style={[styles.chartCard, Shadows.card]}>
          <View style={styles.chartHeader}>
            <View>
              <Text style={styles.chartTitle}>Xu hướng cân nặng</Text>
              <Text style={styles.chartSubtitle}>Mục tiêu của bạn: 65.0 kg</Text>
            </View>
            <View style={styles.trendBadge}>
              <Ionicons name="trending-down" size={14} color={Colors.primary} />
              <Text style={styles.trendBadgeText}>{stats.summary.weightChange} kg</Text>
            </View>
          </View>

          <View style={styles.lineChartArea}>
            {stats.weightTrend.map((pt, i) => (
              <View key={i} style={styles.weightPointCol}>
                <Text style={styles.weightPointVal}>{pt.weightKg}</Text>
                <View style={styles.weightDot} />
                <Text style={styles.chartLabel}>{pt.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* 2. Biểu đồ Calories: Nạp vs Đốt cháy */}
        <View style={[styles.chartCard, Shadows.card]}>
          <View style={styles.chartHeader}>
            <View>
              <Text style={styles.chartTitle}>Năng lượng Calo (Nạp vs Đốt cháy)</Text>
              <Text style={styles.chartSubtitle}>So sánh calo thức ăn và calo tiêu hao</Text>
            </View>
          </View>

          {/* Legend */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendBox, { backgroundColor: Colors.warning }]} />
              <Text style={styles.legendText}>Đã nạp</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendBox, { backgroundColor: Colors.activity }]} />
              <Text style={styles.legendText}>Đốt cháy</Text>
            </View>
          </View>

          {/* Dual Bar Visualizer */}
          <View style={styles.dualBarContainer}>
            {stats.calorieTrend.map((item, i) => {
              const consumedHeight = Math.round((item.consumed / maxCalorie) * 90);
              const burnedHeight = Math.round((item.burned / maxCalorie) * 90);

              return (
                <View key={i} style={styles.dualBarCol}>
                  <View style={styles.barPair}>
                    <View
                      style={[
                        styles.singleBar,
                        { height: consumedHeight, backgroundColor: Colors.warning },
                      ]}
                    />
                    <View
                      style={[
                        styles.singleBar,
                        { height: burnedHeight, backgroundColor: Colors.activity },
                      ]}
                    />
                  </View>
                  <Text style={styles.chartLabel}>{item.label}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* 3. Biểu đồ Hoạt động: Bước chân */}
        <View style={[styles.chartCard, Shadows.card]}>
          <View style={styles.chartHeader}>
            <View>
              <Text style={styles.chartTitle}>Vận động & Số bước chân</Text>
              <Text style={styles.chartSubtitle}>Mục tiêu: 10,000 bước/ngày</Text>
            </View>
          </View>

          <View style={styles.stepBarContainer}>
            {stats.activityTrend.map((item, i) => {
              const heightPct = Math.round((item.steps / maxSteps) * 100);
              return (
                <View key={i} style={styles.stepBarCol}>
                  <Text style={styles.stepBarVal}>{Math.round(item.steps / 1000)}k</Text>
                  <View style={styles.stepBarTrack}>
                    <View style={[styles.stepBarFill, { height: `${heightPct}%` }]} />
                  </View>
                  <Text style={styles.chartLabel}>{item.label}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* 4. Biểu đồ Giấc ngủ */}
        <View style={[styles.chartCard, Shadows.card]}>
          <View style={styles.chartHeader}>
            <View>
              <Text style={styles.chartTitle}>Thời lượng giấc ngủ</Text>
              <Text style={styles.chartSubtitle}>Khuyến nghị: 7 - 9 giờ</Text>
            </View>
          </View>

          <View style={styles.sleepBarContainer}>
            {stats.sleepTrend.map((item, i) => {
              const heightPct = Math.round((item.hours / maxSleep) * 100);
              return (
                <View key={i} style={styles.sleepBarCol}>
                  <Text style={styles.sleepBarVal}>{item.hours}h</Text>
                  <View style={styles.sleepBarTrack}>
                    <View style={[styles.sleepBarFill, { height: `${heightPct}%` }]} />
                  </View>
                  <Text style={styles.chartLabel}>{item.label}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Medical Non-diagnostic Disclaimer */}
        <View style={styles.disclaimerCard}>
          <Ionicons name="shield-checkmark-outline" size={16} color={Colors.textSecondary} />
          <Text style={styles.disclaimerText}>
            Lưu ý: Báo cáo và số liệu thống kê được tổng hợp nhằm hỗ trợ theo dõi lối sống, dinh dưỡng và luyện tập cá nhân. Không đưa ra chẩn đoán y khoa hay thay thế tư vấn từ bác sĩ chuyên khoa.
          </Text>
        </View>

        <View style={styles.bottomSpacer} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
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
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  placeholder: {
    width: 38,
  },
  contentContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xxl,
  },
  filterSegment: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  filterBtn: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: BorderRadius.lg,
  },
  filterBtnActive: {
    backgroundColor: Colors.secondary,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  filterTextActive: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  summaryGrid: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  kpiTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  kpiLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  kpiVal: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginVertical: 2,
  },
  kpiTrend: {
    fontSize: 11,
    color: Colors.primary,
    fontWeight: '600',
  },
  kpiSub: {
    fontSize: 10,
    color: Colors.textTertiary,
  },
  chartCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xxl,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  chartTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  chartSubtitle: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  trendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.secondary,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.round,
    gap: 2,
  },
  trendBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  lineChartArea: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    height: 70,
    paddingTop: Spacing.sm,
  },
  weightPointCol: {
    alignItems: 'center',
  },
  weightPointVal: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  weightDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
    marginBottom: 4,
  },
  chartLabel: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
  legendRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendBox: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  legendText: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  dualBarContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    height: 115,
  },
  dualBarCol: {
    alignItems: 'center',
  },
  barPair: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    height: 95,
  },
  singleBar: {
    width: 7,
    borderRadius: 3,
  },
  stepBarContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    height: 115,
  },
  stepBarCol: {
    alignItems: 'center',
    flex: 1,
  },
  stepBarVal: {
    fontSize: 10,
    color: Colors.textTertiary,
    marginBottom: 2,
  },
  stepBarTrack: {
    width: 12,
    height: 80,
    backgroundColor: Colors.background,
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  stepBarFill: {
    backgroundColor: Colors.primary,
    borderRadius: 6,
    width: '100%',
  },
  sleepBarContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    height: 115,
  },
  sleepBarCol: {
    alignItems: 'center',
    flex: 1,
  },
  sleepBarVal: {
    fontSize: 10,
    color: Colors.textTertiary,
    marginBottom: 2,
  },
  sleepBarTrack: {
    width: 12,
    height: 80,
    backgroundColor: Colors.background,
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  sleepBarFill: {
    backgroundColor: Colors.sleep,
    borderRadius: 6,
    width: '100%',
  },
  disclaimerCard: {
    flexDirection: 'row',
    gap: Spacing.sm,
    backgroundColor: Colors.cardSubtle,
    padding: Spacing.md,
    borderRadius: BorderRadius.xl,
    marginTop: Spacing.xs,
  },
  disclaimerText: {
    fontSize: 11,
    color: Colors.textSecondary,
    flex: 1,
    lineHeight: 16,
  },
  bottomSpacer: {
    height: Spacing.xxxl,
  },
});
