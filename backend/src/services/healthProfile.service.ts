import HealthProfileModel, {
  type ACTIVITY_LEVELS,
  type GENDERS,
  type HEALTH_GOALS,
} from "../models/HealthProfile.js";

export type Gender = (typeof GENDERS)[number];
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];
export type HealthGoal = (typeof HEALTH_GOALS)[number];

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

export interface HealthProfileResult extends HealthProfileInput {
  id: string;
  bmi: number;
  tdee: number;
  dailyCalorieTarget: number;
  onboardingCompleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class HealthProfileAlreadyExistsError extends Error {
  constructor() {
    super("A health profile already exists for this account");
    this.name = "HealthProfileAlreadyExistsError";
  }
}

const isDuplicateKeyError = (error: unknown): error is { code: number } =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11_000;

const calculateHealthMetrics = (
  input: Pick<
    HealthProfileInput,
    "age" | "gender" | "heightCm" | "weightKg" | "activityLevel" | "healthGoal"
  >,
): { bmi: number; tdee: number; dailyCalorieTarget: number } => {
  const heightM = input.heightCm / 100;
  const bmi = Math.round((input.weightKg / (heightM * heightM)) * 10) / 10;

  let bmr = 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age;
  bmr = input.gender === "female" ? bmr - 161 : bmr + 5;

  const activityFactors: Record<ActivityLevel, number> = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    very_active: 1.725,
  };
  const tdee = Math.round(bmr * activityFactors[input.activityLevel]);

  return {
    bmi,
    tdee,
    dailyCalorieTarget: input.healthGoal === "weight_loss" ? tdee - 400 : tdee,
  };
};

const toHealthProfileResult = (profile: {
  _id: { toString(): string };
  age: number;
  gender: Gender;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  activityLevel: ActivityLevel;
  healthGoal: HealthGoal;
  dailyWaterTargetMl: number;
  dailyStepTarget: number;
  bmi: number;
  tdee: number;
  dailyCalorieTarget: number;
  onboardingCompleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}): HealthProfileResult => ({
  id: profile._id.toString(),
  age: profile.age,
  gender: profile.gender,
  heightCm: profile.heightCm,
  weightKg: profile.weightKg,
  targetWeightKg: profile.targetWeightKg,
  activityLevel: profile.activityLevel,
  healthGoal: profile.healthGoal,
  dailyWaterTargetMl: profile.dailyWaterTargetMl,
  dailyStepTarget: profile.dailyStepTarget,
  bmi: profile.bmi,
  tdee: profile.tdee,
  dailyCalorieTarget: profile.dailyCalorieTarget,
  onboardingCompleted: profile.onboardingCompleted,
  createdAt: profile.createdAt,
  updatedAt: profile.updatedAt,
});

export const getHealthProfile = async (
  userId: string,
): Promise<HealthProfileResult | null> => {
  const profile = await HealthProfileModel.findOne({ userId }).exec();
  return profile ? toHealthProfileResult(profile) : null;
};

export const createOrUpdateHealthProfile = async (
  userId: string,
  input: HealthProfileInput,
): Promise<HealthProfileResult> => {
  const calculatedFields = calculateHealthMetrics(input);

  try {
    const profile = await HealthProfileModel.findOneAndUpdate(
      { userId },
      {
        $set: {
          ...input,
          ...calculatedFields,
          onboardingCompleted: true,
        },
        $setOnInsert: { userId },
      },
      { new: true, runValidators: true, upsert: true },
    ).exec();

    if (!profile) {
      throw new Error("Health profile upsert did not return a document");
    }

    return toHealthProfileResult(profile);
  } catch (error: unknown) {
    if (isDuplicateKeyError(error)) {
      throw new HealthProfileAlreadyExistsError();
    }
    throw error;
  }
};

export const updateHealthProfile = async (
  userId: string,
  input: Partial<HealthProfileInput>,
): Promise<HealthProfileResult | null> => {
  const currentProfile = await HealthProfileModel.findOne({ userId }).exec();

  if (!currentProfile) {
    return null;
  }

  const mergedInput: HealthProfileInput = {
    age: input.age ?? currentProfile.age,
    gender: input.gender ?? currentProfile.gender,
    heightCm: input.heightCm ?? currentProfile.heightCm,
    weightKg: input.weightKg ?? currentProfile.weightKg,
    targetWeightKg: input.targetWeightKg ?? currentProfile.targetWeightKg,
    activityLevel: input.activityLevel ?? currentProfile.activityLevel,
    healthGoal: input.healthGoal ?? currentProfile.healthGoal,
    dailyWaterTargetMl:
      input.dailyWaterTargetMl ?? currentProfile.dailyWaterTargetMl,
    dailyStepTarget: input.dailyStepTarget ?? currentProfile.dailyStepTarget,
  };
  const calculatedFields = calculateHealthMetrics(mergedInput);

  const profile = await HealthProfileModel.findOneAndUpdate(
    { userId },
    { $set: { ...input, ...calculatedFields } },
    { new: true, runValidators: true },
  ).exec();

  return profile ? toHealthProfileResult(profile) : null;
};
