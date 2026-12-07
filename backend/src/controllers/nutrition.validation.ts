import { z } from "zod";
import { MEAL_TYPES } from "../models/NutritionMeal.js";

const nonEmpty = z.string().trim().min(1);
const nutrient = z.number().nonnegative();
const occurredAt = z.iso.datetime({ offset: true })
  .refine((value) => Number.isFinite(Date.parse(value)), "Invalid timestamp")
  .transform((value) => new Date(value));

const timeZone = nonEmpty.refine((value) => {
  if (/^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, "Invalid IANA timezone");

const mealItem = z.strictObject({
  itemId: nonEmpty,
  catalogFoodId: nonEmpty.optional(),
  name: nonEmpty,
  servingSize: nonEmpty,
  servingMultiplier: z.number().positive(),
  category: nonEmpty.optional(),
  nutritionPerServing: z.strictObject({
    calories: nutrient,
    proteinG: nutrient,
    carbsG: nutrient,
    fatG: nutrient,
  }),
}).refine(({ nutritionPerServing, servingMultiplier }) =>
  Object.values(nutritionPerServing).every((value) => Number.isFinite(value * servingMultiplier)),
  "Scaled nutrients must be finite");

const mealFields = z.strictObject({
  type: z.enum(MEAL_TYPES),
  title: nonEmpty,
  occurredAt,
  timeZone,
  completed: z.boolean().optional(),
  items: z.array(mealItem).optional(),
});

export const createMealSchema = mealFields.extend({ clientRequestId: nonEmpty.max(128).optional() });

export const patchMealSchema = mealFields.partial()
  .refine((input) => Object.keys(input).length > 0, "At least one meal field is required");

export const createWaterSchema = z.strictObject({
  occurredAt,
  timeZone,
  amountMl: z.int().positive(),
  clientRequestId: nonEmpty.optional(),
});

export const updateWaterTotalSchema = z.strictObject({
  date: z.iso.date(),
  occurredAt,
  timeZone,
  waterConsumedMl: z.int().nonnegative(),
  expectedRevision: z.int().nonnegative(),
  clientRequestId: nonEmpty,
});

export const dailyQuerySchema = z.strictObject({ date: z.iso.date() });
const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId");
export const mealParamsSchema = z.strictObject({ mealId: objectId });
export const waterParamsSchema = z.strictObject({ waterId: objectId });
export const emptyQuerySchema = z.strictObject({});
export const emptyBodySchema = z.strictObject({}).optional();

export type CreateMealInput = z.output<typeof createMealSchema>;
export type PatchMealInput = z.output<typeof patchMealSchema>;
export type CreateWaterInput = z.output<typeof createWaterSchema>;
export type UpdateWaterTotalInput = z.output<typeof updateWaterTotalSchema>;
