import { DailyActivity, WorkoutRecord } from '@/types/activity';

export interface ActivityOption {
  id: string;
  name: string;
  category: WorkoutRecord['category'];
  icon: string;
  caloriesPerMinute: number;
  description: string;
  tracksDistance?: boolean;
}

const walkingCaloriesPerMinute = 4.5;

export const mockActivityOptions: ActivityOption[] = [
  {
    id: 'act_1',
    tracksDistance: true,
    name: 'Chạy bộ (Running)',
    category: 'cardio',
    icon: 'walk-outline',
    caloriesPerMinute: 9.0,
    description: 'Chạy ngoài trời hoặc máy chạy bộ tốc độ 8 - 10 km/h',
  },
  {
    id: 'act_2',
    tracksDistance: true,
    name: 'Đi bộ nhanh (Brisk Walk)',
    category: 'cardio',
    icon: 'footsteps-outline',
    caloriesPerMinute: walkingCaloriesPerMinute,
    description: 'Đi bộ công viên, máy đi bộ dốc nhẹ',
  },
  {
    id: 'act_3',
    tracksDistance: true,
    name: 'Đạp xe (Cycling)',
    category: 'cardio',
    icon: 'bicycle-outline',
    caloriesPerMinute: 7.5,
    description: 'Đạp xe dạo phố hoặc đạp xe trong nhà',
  },
  {
    id: 'act_4',
    name: 'Tập Gym kháng lực (Gym)',
    category: 'strength',
    icon: 'barbell-outline',
    caloriesPerMinute: 6.0,
    description: 'Nâng tạ, tập máy cơ bắp, bodyweight',
  },
  {
    id: 'act_5',
    name: 'Yoga & Giãn cơ (Yoga)',
    category: 'flexibility',
    icon: 'body-outline',
    caloriesPerMinute: 3.5,
    description: 'Kéo giãn cơ thể, hít thở và phục hồi khớp',
  },
  {
    id: 'act_6',
    tracksDistance: true,
    name: 'Bơi lội (Swimming)',
    category: 'sport',
    icon: 'water-outline',
    caloriesPerMinute: 8.5,
    description: 'Bơi sải, bơi ếch toàn thân',
  },
];

export const hikingActivityOption: ActivityOption = {
  id: 'act_hiking',
  name: 'Đi bộ đường dài (Hiking)',
  category: 'cardio',
  icon: 'trail-sign-outline',
  caloriesPerMinute: walkingCaloriesPerMinute,
  description: 'Đi bộ đường dài',
  tracksDistance: true,
};

export const mockWorkouts: WorkoutRecord[] = [
  {
    id: 'wo_1',
    category: 'cardio',
    title: 'Chạy bộ công viên buổi sáng',
    durationMinutes: 30,
    caloriesBurned: 260,
    distanceKm: 3.8,
    heartRateAvg: 142,
    time: '06:15',
    icon: 'walk-outline',
  },
  {
    id: 'wo_2',
    category: 'strength',
    title: 'Tập kháng lực thân trên (Gym)',
    durationMinutes: 40,
    caloriesBurned: 225,
    heartRateAvg: 128,
    time: '17:30',
    icon: 'barbell-outline',
  },
];

export const mockDailyActivity: DailyActivity = {
  date: '2026-11-19',
  steps: 8420,
  stepTarget: 10000,
  activeMinutes: 48,
  activeTargetMinutes: 60,
  distanceKm: 5.6,
  caloriesBurned: 485,
  calorieTarget: 500,
  workouts: mockWorkouts,
  weeklySteps: [
    { dayName: 'T2', date: '2026-11-13', steps: 9400 },
    { dayName: 'T3', date: '2026-11-14', steps: 11200 },
    { dayName: 'T4', date: '2026-11-15', steps: 7800 },
    { dayName: 'T5', date: '2026-11-16', steps: 10450 },
    { dayName: 'T6', date: '2026-11-17', steps: 8900 },
    { dayName: 'T7', date: '2026-11-18', steps: 12300 },
    { dayName: 'CN', date: '2026-11-19', steps: 8420, isToday: true },
  ],
};
