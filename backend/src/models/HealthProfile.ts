import { model, Schema, type InferSchemaType } from "mongoose";

export const GENDERS = ["male", "female", "other"] as const;
export const ACTIVITY_LEVELS = [
  "sedentary",
  "light",
  "moderate",
  "very_active",
] as const;
export const HEALTH_GOALS = [
  "weight_loss",
  "muscle_gain",
  "maintenance",
  "endurance",
] as const;

const healthProfileSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    age: { type: Number, required: true, min: 10, max: 120 },
    gender: { type: String, enum: GENDERS, required: true },
    heightCm: { type: Number, required: true, min: 100, max: 250 },
    weightKg: { type: Number, required: true, min: 30, max: 300 },
    targetWeightKg: { type: Number, required: true, min: 30, max: 300 },
    activityLevel: { type: String, enum: ACTIVITY_LEVELS, required: true },
    healthGoal: { type: String, enum: HEALTH_GOALS, required: true },
    dailyWaterTargetMl: { type: Number, required: true, min: 500, max: 10_000 },
    dailyStepTarget: { type: Number, required: true, min: 1_000, max: 100_000 },
    bmi: { type: Number, required: true, min: 0 },
    tdee: { type: Number, required: true, min: 0 },
    dailyCalorieTarget: { type: Number, required: true, min: 0 },
    onboardingCompleted: { type: Boolean, required: true, default: true },
  },
  {
    timestamps: true,
  },
);

healthProfileSchema.index({ userId: 1 }, { unique: true });

export type HealthProfile = InferSchemaType<typeof healthProfileSchema>;

const HealthProfileModel = model<HealthProfile>(
  "HealthProfile",
  healthProfileSchema,
);

export default HealthProfileModel;
