import { createHash } from "node:crypto";
import NutritionMealModel, { type NutritionMeal } from "../models/NutritionMeal.js";
import NutritionWaterLogModel, { type NutritionWaterLog } from "../models/NutritionWaterLog.js";
import HealthProfileModel from "../models/HealthProfile.js";
import UserModel from "../models/User.js";
import type { ClientSession } from "mongoose";
import type {
  CreateMealInput, CreateWaterInput, PatchMealInput, UpdateWaterTotalInput,
} from "../controllers/nutrition.validation.js";

const getLocalDate = (occurredAt: Date, timeZone: string): string => {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    calendar: "iso8601",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(occurredAt);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  return `${year?.padStart(4, "0")}-${month}-${day}`;
};

// Serialize water writes per account without adding a collection or a user-facing field.
const lockWaterWrites = async (userId: string, session: ClientSession): Promise<number> => {
  const user = await UserModel.findOneAndUpdate(
    { _id: userId }, { $inc: { __v: 1 } },
    { session, timestamps: false, returnDocument: "before" },
  ).select("__v").lean<{ __v?: number }>().exec();
  if (!user) throw new Error("Water log owner not found");
  return user.__v ?? 0;
};

const toMeal = (meal: NutritionMeal & { _id: { toString(): string } }) => ({
  id: meal._id.toString(),
  localDate: meal.localDate,
  occurredAt: meal.occurredAt,
  timeZone: meal.timeZone,
  type: meal.type,
  title: meal.title,
  completed: meal.completed,
  items: meal.items,
  createdAt: meal.createdAt,
  updatedAt: meal.updatedAt,
});

const toWaterLog = (log: NutritionWaterLog & { _id: { toString(): string } }) => ({
  id: log._id.toString(),
  localDate: log.localDate,
  occurredAt: log.occurredAt,
  timeZone: log.timeZone,
  amountMl: log.amountMl,
  clientRequestId: log.clientRequestId,
  createdAt: log.createdAt,
  updatedAt: log.updatedAt,
});

export const getDailyNutrition = async (userId: string, date: string) => {
  const filter = { userId, localDate: date };
  const sort = { occurredAt: 1, _id: 1 } as const;
  // Read the revision first. An intervening write makes this revision stale and blocks a save.
  const user = await UserModel.findById(userId).select("__v").lean<{ __v?: number }>().exec();
  const [meals, waterLogs] = await Promise.all([
    NutritionMealModel.find(filter).sort(sort).lean().exec(),
    NutritionWaterLogModel.find(filter).sort(sort).lean().exec(),
  ]);

  let caloriesConsumed = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;
  for (const meal of meals) {
    if (!meal.completed) continue;
    for (const { nutritionPerServing: nutrients, servingMultiplier } of meal.items) {
      caloriesConsumed += nutrients.calories * servingMultiplier;
      proteinG += nutrients.proteinG * servingMultiplier;
      carbsG += nutrients.carbsG * servingMultiplier;
      fatG += nutrients.fatG * servingMultiplier;
    }
  }

  const normalizeNutritionNumber = (value: number): number =>
    Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;

  return {
    meals: meals.map(toMeal),
    waterLogs: waterLogs.map(toWaterLog),
    waterRevision: user?.__v ?? 0,
    summary: {
      caloriesConsumed: normalizeNutritionNumber(caloriesConsumed),
      proteinG: normalizeNutritionNumber(proteinG),
      carbsG: normalizeNutritionNumber(carbsG),
      fatG: normalizeNutritionNumber(fatG),
      waterConsumedMl: waterLogs.reduce((total, log) => total + log.amountMl, 0),
    },
  };
};


export const createMeal = async (userId: string, input: CreateMealInput) => {
  const { clientRequestId, occurredAt, timeZone, type, title, completed = false, items = [] } = input;
  const createRequestHash = clientRequestId ? createHash("sha256").update(JSON.stringify([
    occurredAt.toISOString(), timeZone, type, title, completed,
    items.map((item) => [
      item.itemId, item.catalogFoodId, item.name, item.servingSize, item.servingMultiplier, item.category,
      item.nutritionPerServing.calories, item.nutritionPerServing.proteinG,
      item.nutritionPerServing.carbsG, item.nutritionPerServing.fatG,
    ]),
  ])).digest("hex") : undefined;

  if (clientRequestId) await NutritionMealModel.init();
  try {
    const meal = await NutritionMealModel.create({
      occurredAt, timeZone, type, title, completed, items, userId,
      localDate: getLocalDate(occurredAt, timeZone), clientRequestId, createRequestHash,
    });
    return { kind: "created", meal: toMeal(meal) } as const;
  } catch (error: unknown) {
    if (!clientRequestId || typeof error !== "object" || error === null ||
      !("code" in error) || error.code !== 11000) throw error;

    const existing = await NutritionMealModel.findOne({ userId, clientRequestId }).lean().exec();
    if (!existing || existing.createRequestHash !== createRequestHash) {
      return { kind: "conflict" } as const;
    }
    return { kind: "replayed", meal: toMeal(existing) } as const;
  }
};

export const getMeal = async (userId: string, mealId: string) => {
  const meal = await NutritionMealModel.findOne({ _id: mealId, userId }).lean().exec();
  return meal ? toMeal(meal) : null;
};

export const updateMeal = async (userId: string, mealId: string, input: PatchMealInput) => {
  const ownerFilter = { _id: mealId, userId };
  const options = { new: true, runValidators: true };
  if (input.occurredAt === undefined && input.timeZone === undefined) {
    const meal = await NutritionMealModel.findOneAndUpdate(
      ownerFilter, { $set: input }, options,
    ).lean().exec();
    return meal ? toMeal(meal) : null;
  }

  // Ensure the date is based on the same time and zone pair that is actually updated.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await NutritionMealModel.findOne(ownerFilter).lean().exec();
    if (!current) return null;
    const localDate = getLocalDate(
      input.occurredAt ?? current.occurredAt,
      input.timeZone ?? current.timeZone,
    );
    const meal = await NutritionMealModel.findOneAndUpdate(
      { ...ownerFilter, occurredAt: current.occurredAt, timeZone: current.timeZone },
      { $set: { ...input, localDate } },
      options,
    ).lean().exec();
    if (meal) return toMeal(meal);
  }
  if (!(await NutritionMealModel.exists(ownerFilter))) return null;
  throw new Error("Concurrent meal update");
};

export const deleteMeal = async (userId: string, mealId: string): Promise<boolean> =>
  (await NutritionMealModel.deleteOne({ _id: mealId, userId }).exec()).deletedCount === 1;

export const createWaterLog = async (userId: string, input: CreateWaterInput) => {
  try {
    return await NutritionWaterLogModel.db.transaction(async (session) => {
      await lockWaterWrites(userId, session);
      const [log] = await NutritionWaterLogModel.create([{
        ...input,
        userId,
        localDate: getLocalDate(input.occurredAt, input.timeZone),
      }], { session });
      return { kind: "created", waterLog: toWaterLog(log) } as const;
    });
  } catch (error: unknown) {
    if (!input.clientRequestId || typeof error !== "object" ||
      error === null || !("code" in error) || error.code !== 11000) throw error;

    const existing = await NutritionWaterLogModel.findOne({
      userId,
      clientRequestId: input.clientRequestId,
    }).lean().exec();
    if (!existing || existing.amountMl !== input.amountMl ||
      existing.timeZone !== input.timeZone ||
      existing.occurredAt.getTime() !== input.occurredAt.getTime()) {
      return { kind: "conflict" } as const;
    }
    return { kind: "replayed", waterLog: toWaterLog(existing) } as const;
  }
};

export const deleteWaterLog = async (userId: string, waterId: string): Promise<boolean> =>
  NutritionWaterLogModel.db.transaction(async (session) => {
    await lockWaterWrites(userId, session);
    return (await NutritionWaterLogModel.deleteOne({ _id: waterId, userId }, { session }).exec())
      .deletedCount === 1;
  });

export const updateWaterTotal = async (userId: string, input: UpdateWaterTotalInput) => {
  const { date, occurredAt, timeZone, waterConsumedMl, expectedRevision, clientRequestId } = input;
  if (getLocalDate(occurredAt, timeZone) !== date) return "invalid_date";

  return NutritionWaterLogModel.db.transaction(async (session) => {
    const owner = await UserModel.findById(userId).select("__v").session(session).lean<{ __v?: number }>().exec();
    const profile = await HealthProfileModel.findOne({ userId })
      .select("dailyWaterTargetMl").session(session).lean().exec();
    if (!profile || waterConsumedMl > profile.dailyWaterTargetMl) return "invalid_target";

    const filter = { userId, localDate: date };
    const logs = await NutritionWaterLogModel.find(filter)
      .sort({ occurredAt: -1, _id: -1 }).session(session).lean().exec();
    const currentTotal = logs.reduce((total, log) => total + log.amountMl, 0);
    if (currentTotal === waterConsumedMl) return "saved";
    if (!owner || (owner.__v ?? 0) !== expectedRevision) return "conflict";
    await lockWaterWrites(userId, session);

    if (waterConsumedMl > currentTotal) {
      const existingRequest = await NutritionWaterLogModel.exists({ userId, clientRequestId }).session(session);
      if (existingRequest) return "conflict";
      await NutritionWaterLogModel.create([{
        ...filter, occurredAt, timeZone, clientRequestId, amountMl: waterConsumedMl - currentTotal,
      }], { session });
      return "saved";
    }

    let remaining = currentTotal - waterConsumedMl;
    for (const log of logs) {
      if (remaining === 0) break;
      const logFilter = { ...filter, _id: log._id };
      if (remaining >= log.amountMl) {
        await NutritionWaterLogModel.deleteOne(logFilter, { session }).exec();
        remaining -= log.amountMl;
      } else {
        await NutritionWaterLogModel.updateOne(
          logFilter, { $set: { amountMl: log.amountMl - remaining } },
          { session, runValidators: true },
        ).exec();
        remaining = 0;
      }
    }
    return "saved";
  });
};
