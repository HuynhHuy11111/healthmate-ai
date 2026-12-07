import type { WorkoutCategory } from '@/types/activity';

export const activityGroups = {
  cardio: 'Cardio',
  martial: 'Võ thuật',
  team: 'Thể thao đồng đội',
  individual: 'Thể thao cá nhân',
  gym: 'Gym và thể lực',
  mobility: 'Yoga và vận động nhẹ',
} as const;
export type ActivityGroup = keyof typeof activityGroups;
export const activityIntensities = ['Nhẹ', 'Vừa', 'Mạnh'] as const;
export type ActivityIntensity = 0 | 1 | 2;
type CalorieRates = readonly [light: number, moderate: number, strong: number];
type Sport = {
  id: string;
  name: string;
  group: ActivityGroup;
  category: WorkoutCategory;
  distance: boolean;
  rates: CalorieRates;
};

// App-defined estimates in kcal/minute. These are reference rates, independent of weight and distance.
export const activityCatalog: readonly Sport[] = [
  { id: 'running', name: 'Chạy bộ', group: 'cardio', category: 'cardio', distance: true, rates: [7, 10, 14] },
  { id: 'walking', name: 'Đi bộ', group: 'cardio', category: 'cardio', distance: true, rates: [2.5, 3.5, 4.5] },
  { id: 'brisk-walk', name: 'Đi bộ nhanh', group: 'cardio', category: 'cardio', distance: true, rates: [3.5, 5, 6.5] },
  { id: 'cycling', name: 'Đạp xe', group: 'cardio', category: 'cardio', distance: true, rates: [4, 7, 11] },
  { id: 'indoor-cycling', name: 'Đạp xe trong nhà', group: 'cardio', category: 'cardio', distance: true, rates: [3.5, 6, 10] },
  { id: 'rope', name: 'Nhảy dây', group: 'cardio', category: 'cardio', distance: false, rates: [7, 10, 13] },
  { id: 'stairs', name: 'Leo cầu thang', group: 'cardio', category: 'cardio', distance: false, rates: [4, 7, 10] },
  { id: 'mountain', name: 'Leo núi', group: 'cardio', category: 'cardio', distance: true, rates: [5, 8, 11] },
  { id: 'hiking', name: 'Đi bộ đường dài', group: 'cardio', category: 'cardio', distance: true, rates: [4, 6, 8] },
  { id: 'karate', name: 'Karate', group: 'martial', category: 'sport', distance: false, rates: [4, 7, 10] },
  { id: 'taekwondo', name: 'Taekwondo', group: 'martial', category: 'sport', distance: false, rates: [4.5, 7.5, 11] },
  { id: 'judo', name: 'Judo', group: 'martial', category: 'sport', distance: false, rates: [4.5, 8, 11.5] },
  { id: 'boxing', name: 'Boxing', group: 'martial', category: 'sport', distance: false, rates: [5, 8, 12] },
  { id: 'kickboxing', name: 'Kickboxing', group: 'martial', category: 'sport', distance: false, rates: [5, 8.5, 12] },
  { id: 'muay-thai', name: 'Muay Thai', group: 'martial', category: 'sport', distance: false, rates: [5, 9, 12.5] },
  { id: 'mma', name: 'MMA', group: 'martial', category: 'sport', distance: false, rates: [5, 9.5, 13] },
  { id: 'bjj', name: 'Brazilian Jiu-Jitsu', group: 'martial', category: 'sport', distance: false, rates: [4, 7, 10] },
  { id: 'martial', name: 'Tập võ tổng hợp', group: 'martial', category: 'sport', distance: false, rates: [4, 7.5, 11] },
  { id: 'drills', name: 'Luyện kỹ thuật võ thuật', group: 'martial', category: 'sport', distance: false, rates: [3, 5, 7] },
  { id: 'soccer', name: 'Bóng đá', group: 'team', category: 'sport', distance: true, rates: [4, 7, 10] },
  { id: 'basketball', name: 'Bóng rổ', group: 'team', category: 'sport', distance: true, rates: [4, 6.5, 10] },
  { id: 'volleyball', name: 'Bóng chuyền', group: 'team', category: 'sport', distance: false, rates: [3, 5, 7] },
  { id: 'handball', name: 'Bóng ném', group: 'team', category: 'sport', distance: true, rates: [4.5, 7.5, 10.5] },
  { id: 'table-tennis', name: 'Bóng bàn', group: 'team', category: 'sport', distance: false, rates: [2.5, 4, 5.5] },
  { id: 'badminton', name: 'Cầu lông', group: 'individual', category: 'sport', distance: false, rates: [3.5, 5.5, 8] },
  { id: 'tennis', name: 'Tennis', group: 'individual', category: 'sport', distance: false, rates: [4, 6.5, 9] },
  { id: 'pickleball', name: 'Pickleball', group: 'individual', category: 'sport', distance: false, rates: [3.5, 5, 7] },
  { id: 'golf', name: 'Golf', group: 'individual', category: 'sport', distance: true, rates: [2.5, 4, 5.5] },
  { id: 'swimming', name: 'Bơi lội', group: 'individual', category: 'sport', distance: true, rates: [4, 7, 10] },
  { id: 'weights', name: 'Tập tạ', group: 'gym', category: 'strength', distance: false, rates: [3, 5, 7] },
  { id: 'resistance', name: 'Tập kháng lực', group: 'gym', category: 'strength', distance: false, rates: [3, 4.5, 7] },
  { id: 'bodybuilding', name: 'Tập thể hình', group: 'gym', category: 'strength', distance: false, rates: [3, 5, 7.5] },
  { id: 'hiit', name: 'HIIT', group: 'gym', category: 'hiit', distance: false, rates: [5, 8, 12] },
  { id: 'circuit', name: 'Circuit Training', group: 'gym', category: 'strength', distance: false, rates: [4, 6.5, 9] },
  { id: 'crossfit', name: 'CrossFit', group: 'gym', category: 'hiit', distance: false, rates: [5, 8.5, 12.5] },
  { id: 'calisthenics', name: 'Calisthenics', group: 'gym', category: 'strength', distance: false, rates: [3, 5, 8] },
  { id: 'yoga', name: 'Yoga', group: 'mobility', category: 'flexibility', distance: false, rates: [2, 3, 4.5] },
  { id: 'pilates', name: 'Pilates', group: 'mobility', category: 'flexibility', distance: false, rates: [2, 3.5, 5] },
  { id: 'stretch', name: 'Giãn cơ', group: 'mobility', category: 'flexibility', distance: false, rates: [1.5, 2.5, 3.5] },
  { id: 'moving-meditation', name: 'Thiền vận động', group: 'mobility', category: 'flexibility', distance: false, rates: [1.5, 2, 3] },
  { id: 'tai-chi', name: 'Thái cực quyền', group: 'mobility', category: 'flexibility', distance: false, rates: [2, 3, 4.5] },
];

export const activityGroupEstimates: Record<ActivityGroup, { category: WorkoutCategory; rates: CalorieRates }> = {
  cardio: { category: 'cardio', rates: [3.5, 6, 9] },
  martial: { category: 'sport', rates: [4, 7.5, 11] },
  team: { category: 'sport', rates: [3.5, 6, 9] },
  individual: { category: 'sport', rates: [3, 5.5, 8] },
  gym: { category: 'strength', rates: [3, 5, 8] },
  mobility: { category: 'flexibility', rates: [2, 3, 4.5] },
};

export const normalizeActivityName = (text: string) => text.trim().toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

export const searchActivities = (query: string, group?: ActivityGroup) => activityCatalog.filter((item) =>
  (!group || item.group === group) && normalizeActivityName(item.name).includes(normalizeActivityName(query)));

export const parseActivityDistance = (text: string) => {
  const value = text.trim();
  if (!value) return undefined;
  const distance = Number(value.replace(',', '.'));
  return /^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(value) && Number.isFinite(distance) && distance > 0
    ? distance : null;
};

export function estimateActivityCalories(rate: number | undefined, durationMinutes: number) {
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0 ||
    !Number.isSafeInteger(durationMinutes) || durationMinutes <= 0) return null;
  const calories = rate * durationMinutes;
  return Number.isFinite(calories) ? Math.round(calories) : null;
}

