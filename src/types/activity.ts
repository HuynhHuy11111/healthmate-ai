export type WorkoutCategory = 'cardio' | 'strength' | 'flexibility' | 'hiit' | 'sport';

export interface WorkoutRecord {
  id: string;
  category: WorkoutCategory;
  title: string;
  durationMinutes: number;
  caloriesBurned: number;
  distanceKm?: number;
  heartRateAvg?: number;
  time: string;
  icon: string;
}

export interface DayStepData {
  dayName: string;
  date: string;
  steps: number;
  isToday?: boolean;
}

export interface DailyActivity {
  date: string;
  steps: number;
  stepTarget: number;
  activeMinutes: number;
  activeTargetMinutes: number;
  distanceKm: number;
  caloriesBurned: number;
  calorieTarget: number;
  workouts: WorkoutRecord[];
  weeklySteps: DayStepData[];
}

export type ActivityCalorieSource = 'estimated' | 'manual' | 'device';
export type DailyStepSource = 'manual' | 'device';

interface ActivityRecordFields {
  title: string;
  category: WorkoutCategory;
  startedAt: string;
  timeZone: string;
  durationMinutes: number;
  caloriesBurned: number;
  calorieSource: ActivityCalorieSource;
  distanceKm?: number;
  steps?: number;
  heartRateAvg?: number;
  notes?: string;
}

interface ActivityMetadata {
  id: string;
  localDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityRecord extends ActivityRecordFields, ActivityMetadata {}

export interface CreateActivityRecordInput extends ActivityRecordFields {
  clientRequestId: string;
}

type PatchActivityFields = Omit<ActivityRecordFields, 'distanceKm'> & { distanceKm?: number | null };
export type PatchActivityRecordInput = {
  [Key in keyof PatchActivityFields]-?:
    Required<Pick<PatchActivityFields, Key>> & Partial<Omit<PatchActivityFields, Key>>;
}[keyof PatchActivityFields];

export interface UpdateDailyStepsInput {
  localDate: string;
  timeZone: string;
  steps: number;
  source: DailyStepSource;
  observedAt: string;
}

export interface DailyStepLog extends UpdateDailyStepsInput, ActivityMetadata {}

export interface UpdateDailyStepsResult {
  stepLog: DailyStepLog;
  applied: boolean;
}

export interface ActivityDailySummary {
  steps: number;
  caloriesBurned: number;
  totalDurationMinutes: number;
  totalDistanceKm: number;
  activityCount: number;
}

export interface ActivityDailyResponse {
  records: ActivityRecord[];
  stepLog: DailyStepLog | null;
  summary: ActivityDailySummary;
}

export interface ActivityWeeklyDay extends ActivityDailySummary {
  localDate: string;
}

export interface ActivityWeeklyResponse {
  days: ActivityWeeklyDay[];
}

export interface ActivityDeleteResult {
  id: string;
}

