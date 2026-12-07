import { DailySleep } from '@/types/sleep';

export const mockDailySleep: DailySleep = {
  date: '2026-11-19',
  bedtime: '23:15',
  wakeTime: '06:45',
  durationMinutes: 450, // 7 giờ 30 phút
  targetHours: 8.0,
  quality: 'good',
  records: [
    {
      id: 'slp_1',
      date: '2026-11-19',
      bedtime: '23:15',
      wakeTime: '06:45',
      durationMinutes: 450,
      deepSleepMinutes: 110,
      lightSleepMinutes: 240,
      remMinutes: 100,
      quality: 'good',
      notes: 'Ngủ sâu, không tỉnh giấc giữa đêm, thức dậy tỉnh táo.',
    },
  ],
  weeklySleep: [
    { dayName: 'T2', date: '2026-11-13', hours: 7.2, quality: 'good' },
    { dayName: 'T3', date: '2026-11-14', hours: 6.8, quality: 'fair' },
    { dayName: 'T4', date: '2026-11-15', hours: 7.5, quality: 'good' },
    { dayName: 'T5', date: '2026-11-16', hours: 8.0, quality: 'good' },
    { dayName: 'T6', date: '2026-11-17', hours: 7.1, quality: 'good' },
    { dayName: 'T7', date: '2026-11-18', hours: 8.5, quality: 'good' },
    { dayName: 'CN', date: '2026-11-19', hours: 7.5, quality: 'good', isToday: true },
  ],
};

