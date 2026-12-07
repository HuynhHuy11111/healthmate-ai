import { model, Schema, type InferSchemaType } from "mongoose";
import { activityDateFields } from "./activityDateFields.js";

export const WORKOUT_CATEGORIES = ["cardio", "strength", "flexibility", "hiit", "sport"] as const;
export const ACTIVITY_CALORIE_SOURCES = ["estimated", "manual", "device"] as const;

const activityRecordSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
    ...activityDateFields,
    title: { type: String, required: true, trim: true },
    category: { type: String, enum: WORKOUT_CATEGORIES, required: true },
    startedAt: { type: Date, required: true },
    durationMinutes: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    caloriesBurned: { type: Number, required: true, min: 0, validate: Number.isFinite },
    calorieSource: { type: String, enum: ACTIVITY_CALORIE_SOURCES, required: true },
    distanceKm: { type: Number, min: 0, validate: Number.isFinite },
    steps: { type: Number, min: 0, validate: Number.isSafeInteger },
    heartRateAvg: { type: Number, min: 0, validate: Number.isFinite },
    notes: { type: String, trim: true },
    clientRequestId: { type: String, trim: true, minlength: 1, maxlength: 128, immutable: true },
    createRequestHash: { type: String, immutable: true },
  },
  { timestamps: true, strict: "throw" },
);

activityRecordSchema.index({ userId: 1, localDate: 1, startedAt: 1 });
activityRecordSchema.index(
  { userId: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } } },
);

export type ActivityRecord = InferSchemaType<typeof activityRecordSchema>;

export default model<ActivityRecord>("ActivityRecord", activityRecordSchema);
