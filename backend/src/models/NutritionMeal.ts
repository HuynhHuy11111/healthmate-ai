import { model, Schema, type InferSchemaType } from "mongoose";

export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;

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

const nutrient = { type: Number, required: true, min: 0, validate: Number.isFinite } as const;

const nutritionPerServingSchema = new Schema(
  { calories: nutrient, proteinG: nutrient, carbsG: nutrient, fatG: nutrient },
  { _id: false, strict: "throw" },
);

const mealItemSchema = new Schema(
  {
    itemId: { type: String, required: true, trim: true },
    catalogFoodId: { type: String, trim: true },
    name: { type: String, required: true, trim: true },
    servingSize: { type: String, required: true, trim: true },
    servingMultiplier: { type: Number, required: true, validate: (value: number) => Number.isFinite(value) && value > 0 },
    category: { type: String, trim: true },
    nutritionPerServing: { type: nutritionPerServingSchema, required: true },
  },
  { _id: false, strict: "throw" },
);

const nutritionMealSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
    localDate: { type: String, required: true, validate: isCalendarDate },
    occurredAt: { type: Date, required: true },
    timeZone: { type: String, required: true, validate: isIanaTimeZone },
    type: { type: String, enum: MEAL_TYPES, required: true },
    title: { type: String, required: true, trim: true },
    completed: { type: Boolean, required: true, default: false },
    items: { type: [mealItemSchema], required: true, default: [] },
    clientRequestId: { type: String, trim: true, minlength: 1, immutable: true },
    createRequestHash: { type: String, immutable: true },
  },
  { timestamps: true, strict: "throw" },
);

nutritionMealSchema.index({ userId: 1, localDate: 1, occurredAt: 1 });
nutritionMealSchema.index(
  { userId: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } } },
);

export type NutritionMeal = InferSchemaType<typeof nutritionMealSchema>;

export default model<NutritionMeal>("NutritionMeal", nutritionMealSchema);
