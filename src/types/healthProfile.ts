import type { ActivityLevel, Gender, HealthGoal } from './user';

export interface HealthProfileInput {
  age: number;
  gender: Gender;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  activityLevel: ActivityLevel;
  healthGoal: HealthGoal;
  dailyWaterTargetMl: number;
  dailyStepTarget: number;
}

export type HealthProfilePatchInput = Partial<HealthProfileInput>;

export interface HealthProfileRecord extends HealthProfileInput {
  id: string;
  bmi: number;
  tdee: number;
  dailyCalorieTarget: number;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HealthProfileGetResponse {
  success: true;
  message: string;
  data: {
    profile: HealthProfileRecord | null;
  };
}

export interface HealthProfileMutationResponse {
  success: true;
  message: string;
  data: {
    profile: HealthProfileRecord;
  };
}
