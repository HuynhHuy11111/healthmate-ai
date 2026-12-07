import { HealthStatistics } from '@/types/statistics';

export const mockStatisticsData: Record<'day' | 'week' | 'month', HealthStatistics> = {
  day: {
    timeFilter: 'day',
    weightTrend: [
      { label: 'Sáng', weightKg: 68.2 },
      { label: 'Trưa', weightKg: 68.6 },
      { label: 'Tối', weightKg: 68.5 },
    ],
    calorieTrend: [
      { label: 'Sáng', consumed: 420, burned: 260 },
      { label: 'Trưa', consumed: 580, burned: 80 },
      { label: 'Xế', consumed: 185, burned: 60 },
      { label: 'Tối', consumed: 480, burned: 85 },
    ],
    activityTrend: [
      { label: '06h', steps: 3200, minutes: 30 },
      { label: '12h', steps: 2100, minutes: 15 },
      { label: '18h', steps: 3120, minutes: 25 },
    ],
    sleepTrend: [{ label: 'Đêm qua', hours: 7.5 }],
    summary: {
      avgCalories: 1665,
      avgSteps: 8420,
      avgSleepHours: 7.5,
      currentWeight: 68.5,
      weightChange: -0.3,
    },
  },
  week: {
    timeFilter: 'week',
    weightTrend: [
      { label: 'T2', weightKg: 69.1 },
      { label: 'T3', weightKg: 68.9 },
      { label: 'T4', weightKg: 68.8 },
      { label: 'T5', weightKg: 68.7 },
      { label: 'T6', weightKg: 68.6 },
      { label: 'T7', weightKg: 68.5 },
      { label: 'CN', weightKg: 68.5 },
    ],
    calorieTrend: [
      { label: 'T2', consumed: 1820, burned: 510 },
      { label: 'T3', consumed: 1750, burned: 580 },
      { label: 'T4', consumed: 1910, burned: 420 },
      { label: 'T5', consumed: 1840, burned: 530 },
      { label: 'T6', consumed: 1780, burned: 490 },
      { label: 'T7', consumed: 1950, burned: 620 },
      { label: 'CN', consumed: 1665, burned: 485 },
    ],
    activityTrend: [
      { label: 'T2', steps: 9400, minutes: 55 },
      { label: 'T3', steps: 11200, minutes: 65 },
      { label: 'T4', steps: 7800, minutes: 40 },
      { label: 'T5', steps: 10450, minutes: 60 },
      { label: 'T6', steps: 8900, minutes: 48 },
      { label: 'T7', steps: 12300, minutes: 75 },
      { label: 'CN', steps: 8420, minutes: 48 },
    ],
    sleepTrend: [
      { label: 'T2', hours: 7.2 },
      { label: 'T3', hours: 6.8 },
      { label: 'T4', hours: 7.5 },
      { label: 'T5', hours: 8.0 },
      { label: 'T6', hours: 7.1 },
      { label: 'T7', hours: 8.5 },
      { label: 'CN', hours: 7.5 },
    ],
    summary: {
      avgCalories: 1816,
      avgSteps: 9781,
      avgSleepHours: 7.5,
      currentWeight: 68.5,
      weightChange: -0.6,
    },
  },
  month: {
    timeFilter: 'month',
    weightTrend: [
      { label: 'Tuần 1', weightKg: 69.8 },
      { label: 'Tuần 2', weightKg: 69.3 },
      { label: 'Tuần 3', weightKg: 68.9 },
      { label: 'Tuần 4', weightKg: 68.5 },
    ],
    calorieTrend: [
      { label: 'Tuần 1', consumed: 1890, burned: 470 },
      { label: 'Tuần 2', consumed: 1840, burned: 510 },
      { label: 'Tuần 3', consumed: 1800, burned: 530 },
      { label: 'Tuần 4', consumed: 1790, burned: 520 },
    ],
    activityTrend: [
      { label: 'Tuần 1', steps: 8700, minutes: 45 },
      { label: 'Tuần 2', steps: 9200, minutes: 52 },
      { label: 'Tuần 3', steps: 9800, minutes: 58 },
      { label: 'Tuần 4', steps: 9600, minutes: 55 },
    ],
    sleepTrend: [
      { label: 'Tuần 1', hours: 7.1 },
      { label: 'Tuần 2', hours: 7.3 },
      { label: 'Tuần 3', hours: 7.6 },
      { label: 'Tuần 4', hours: 7.4 },
    ],
    summary: {
      avgCalories: 1830,
      avgSteps: 9325,
      avgSleepHours: 7.4,
      currentWeight: 68.5,
      weightChange: -1.3,
    },
  },
};

