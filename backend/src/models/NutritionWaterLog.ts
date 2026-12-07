import { model, Schema, type InferSchemaType } from "mongoose";

const localDatePattern = /^\d{4}-\d{2}-\d{2}$/;

const isCalendarDate = (value: string): boolean => {
  if (!localDatePattern.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const isIanaTimeZone = (value: string): boolean => {
  if (/^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

const nutritionWaterLogSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
    localDate: { type: String, required: true, validate: isCalendarDate },
    occurredAt: { type: Date, required: true },
    timeZone: { type: String, required: true, validate: isIanaTimeZone },
    amountMl: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    clientRequestId: { type: String, trim: true, minlength: 1 },
  },
  { timestamps: true, strict: "throw" },
);

nutritionWaterLogSchema.index({ userId: 1, localDate: 1, occurredAt: 1 });
nutritionWaterLogSchema.index(
  { userId: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } } },
);

export type NutritionWaterLog = InferSchemaType<typeof nutritionWaterLogSchema>;

export default model<NutritionWaterLog>("NutritionWaterLog", nutritionWaterLogSchema);
