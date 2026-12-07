export type HealthGoal = 'weight_loss' | 'muscle_gain' | 'maintenance' | 'endurance';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very_active';
export type Gender = 'male' | 'female' | 'other';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatar: string;
  age: number;
  gender: Gender;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  activityLevel: ActivityLevel;
  healthGoal: HealthGoal;
  bmi: number;
  tdee: number;
  dailyCalorieTarget: number;
  dailyWaterTargetMl: number;
  dailyStepTarget: number;
  streakDays: number;
  joinDate: string;
}

export interface BodyMetrics {
  weightKg: number;
  heightCm: number;
  bmi: number;
  bmiStatus: 'underweight' | 'normal' | 'overweight' | 'obese';
  bodyFatPercent?: number;
  lastUpdated: string;
}

