import { model, Schema, type InferSchemaType } from "mongoose";
import { activityDateFields } from "./activityDateFields.js";

export const STEP_SOURCES = ["manual", "device"] as const;

const dailyStepLogSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
    ...activityDateFields,
    localDate: { ...activityDateFields.localDate, immutable: true },
    steps: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
    source: { type: String, enum: STEP_SOURCES, required: true },
    observedAt: { type: Date, required: true },
  },
  { timestamps: true, strict: "throw" },
);

// A daily counter is a snapshot: the next sync replaces it instead of adding to it.
dailyStepLogSchema.index({ userId: 1, localDate: 1 }, { unique: true });

export type DailyStepLog = InferSchemaType<typeof dailyStepLogSchema>;

export default model<DailyStepLog>("DailyStepLog", dailyStepLogSchema);
