import "dotenv/config";

import bcrypt from "bcryptjs";
import mongoose, { Types, type Model } from "mongoose";

import { DEFAULT_DATABASE_NAME, getDatabaseName } from "../src/config/database.js";
import ActivityRecordModel from "../src/models/ActivityRecord.js";
import ChatConsentModel from "../src/models/ChatConsent.js";
import DailyStepLogModel from "../src/models/DailyStepLog.js";
import HealthProfileModel from "../src/models/HealthProfile.js";
import NutritionMealModel from "../src/models/NutritionMeal.js";
import NutritionWaterLogModel from "../src/models/NutritionWaterLog.js";
import SleepRecordModel from "../src/models/SleepRecord.js";
import UserModel from "../src/models/User.js";

const TIME_ZONE = "Asia/Ho_Chi_Minh";
const DEMO_USER_ID = new Types.ObjectId("65a100000000000000000001");
const required = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
};

const localDate = (date: Date): string => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
};

const atLocalHour = (date: string, hour: number, minute = 0): Date =>
  new Date(`${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+07:00`);

const insertOnly = async (model: Model<unknown>, id: string, document: Record<string, unknown>) => {
  await model.updateOne(
    { _id: new Types.ObjectId(id), userId: DEMO_USER_ID },
    { $setOnInsert: { _id: new Types.ObjectId(id), ...document } },
    { upsert: true, runValidators: true },
  );
};

async function seed(): Promise<void> {
  const uri = required("MONGODB_URI");
  const databaseName = getDatabaseName();
  const confirmation = required("DEMO_DATABASE_CONFIRM");
  const password = required("DEMO_USER_PASSWORD");
  const email = (process.env.DEMO_USER_EMAIL?.trim() || "demo@healthmate.local").toLowerCase();

  if (databaseName !== DEFAULT_DATABASE_NAME || confirmation !== databaseName) {
    throw new Error(`Refusing to seed: MONGODB_DATABASE_NAME and DEMO_DATABASE_CONFIRM must both equal ${DEFAULT_DATABASE_NAME}`);
  }
  if (password.length < 12) throw new Error("DEMO_USER_PASSWORD must contain at least 12 characters");

  await mongoose.connect(uri, { dbName: databaseName });

  const [sameId, sameEmail] = await Promise.all([
    UserModel.findById(DEMO_USER_ID).lean().exec(),
    UserModel.findOne({ email }).lean().exec(),
  ]);
  if ((sameId && sameId.email !== email) || (sameEmail && !sameEmail._id.equals(DEMO_USER_ID))) {
    throw new Error("Refusing to seed: demo identity conflicts with existing data");
  }
  if (!sameId) {
    await UserModel.create({
      _id: DEMO_USER_ID,
      name: "Nguyen Minh An (Demo)",
      email,
      passwordHash: await bcrypt.hash(password, 12),
    });
  }

  const today = localDate(new Date());
  const yesterdayDate = new Date(atLocalHour(today, 12).getTime() - 86_400_000);
  const yesterday = localDate(yesterdayDate);

  await HealthProfileModel.updateOne(
    { userId: DEMO_USER_ID },
    { $setOnInsert: {
      userId: DEMO_USER_ID, age: 28, gender: "other", heightCm: 168, weightKg: 64,
      targetWeightKg: 62, activityLevel: "moderate", healthGoal: "maintenance",
      dailyWaterTargetMl: 2200, dailyStepTarget: 8000, bmi: 22.7, tdee: 2100,
      dailyCalorieTarget: 2000, onboardingCompleted: true,
    } },
    { upsert: true, runValidators: true },
  );

  const mealBase = { userId: DEMO_USER_ID, localDate: today, timeZone: TIME_ZONE, completed: true };
  await insertOnly(NutritionMealModel as Model<unknown>, "65a200000000000000000001", {
    ...mealBase, occurredAt: atLocalHour(today, 7, 30), type: "breakfast", title: "Bua sang can bang",
    clientRequestId: "demo-meal-breakfast", createRequestHash: "demo-seed-v1-breakfast",
    items: [{ itemId: "demo-oats", name: "Yen mach va chuoi", servingSize: "1 to", servingMultiplier: 1,
      category: "grain", nutritionPerServing: { calories: 380, proteinG: 14, carbsG: 66, fatG: 8 } }],
  });
  await insertOnly(NutritionMealModel as Model<unknown>, "65a200000000000000000002", {
    ...mealBase, occurredAt: atLocalHour(today, 12), type: "lunch", title: "Bua trua demo",
    clientRequestId: "demo-meal-lunch", createRequestHash: "demo-seed-v1-lunch",
    items: [{ itemId: "demo-rice-chicken", name: "Com ga va rau", servingSize: "1 phan", servingMultiplier: 1,
      category: "meal", nutritionPerServing: { calories: 620, proteinG: 42, carbsG: 72, fatG: 18 } }],
  });
  for (const [index, hour] of [8, 11, 15, 19].entries()) {
    await insertOnly(NutritionWaterLogModel as Model<unknown>, `65a30000000000000000000${index + 1}`, {
      userId: DEMO_USER_ID, localDate: today, occurredAt: atLocalHour(today, hour), timeZone: TIME_ZONE,
      amountMl: 350, clientRequestId: `demo-water-${index + 1}`,
    });
  }
  await insertOnly(ActivityRecordModel as Model<unknown>, "65a400000000000000000001", {
    userId: DEMO_USER_ID, localDate: today, timeZone: TIME_ZONE, title: "Di bo nhanh",
    category: "cardio", startedAt: atLocalHour(today, 17, 30), durationMinutes: 35,
    caloriesBurned: 210, calorieSource: "estimated", distanceKm: 3.2, steps: 4200,
    notes: "Du lieu gia lap cho ban demo", clientRequestId: "demo-activity-walk",
    createRequestHash: "demo-seed-v1-activity",
  });
  await DailyStepLogModel.updateOne(
    { userId: DEMO_USER_ID, localDate: today },
    { $setOnInsert: { userId: DEMO_USER_ID, localDate: today, timeZone: TIME_ZONE, steps: 7350,
      source: "manual", observedAt: atLocalHour(today, 20) } },
    { upsert: true, runValidators: true },
  );
  await insertOnly(SleepRecordModel as Model<unknown>, "65a500000000000000000001", {
    userId: DEMO_USER_ID, localDate: today, timeZone: TIME_ZONE,
    startedAt: atLocalHour(yesterday, 23), endedAt: atLocalHour(today, 6, 45),
    durationMinutes: 465, quality: "good", note: "Giac ngu gia lap",
    clientRequestId: "demo-sleep-today", createRequestHash: "demo-seed-v1-sleep",
  });
  await ChatConsentModel.updateOne(
    { userId: DEMO_USER_ID },
    { $setOnInsert: { userId: DEMO_USER_ID, aiProcessingConsent: true, healthDataConsent: true,
      policyVersion: "demo-v1", revision: "demo-seed-v1", writeRevision: 1 } },
    { upsert: true, runValidators: true },
  );

  await Promise.all([
    UserModel.createIndexes(), HealthProfileModel.createIndexes(), NutritionMealModel.createIndexes(),
    NutritionWaterLogModel.createIndexes(), ActivityRecordModel.createIndexes(), DailyStepLogModel.createIndexes(),
    SleepRecordModel.createIndexes(), ChatConsentModel.createIndexes(),
  ]);
  console.log(`Demo seed ready for ${email} in database ${databaseName} (${today}, ${TIME_ZONE}).`);
}

seed()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Demo seed failed");
    process.exitCode = 1;
  })
  .finally(async () => mongoose.disconnect());
