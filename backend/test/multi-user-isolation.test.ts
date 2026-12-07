import assert from "node:assert/strict";
import test from "node:test";

import type { Request, Response } from "express";

import { createActivitySchema } from "../src/controllers/activity.validation.js";
import { getProfile } from "../src/controllers/healthProfile.controller.js";
import { conversationBody, consentBody, messageBody } from "../src/controllers/chat.validation.js";
import { createMealSchema, createWaterSchema } from "../src/controllers/nutrition.validation.js";
import { createSleepSchema } from "../src/controllers/sleep.validation.js";
import HealthProfileModel from "../src/models/HealthProfile.js";
import {
  createOrUpdateHealthProfile,
  getHealthProfile,
  updateHealthProfile,
  type HealthProfileInput,
} from "../src/services/healthProfile.service.js";
import { createAccessToken, verifyAccessToken } from "../src/utils/jwt.js";

const userA = "64a000000000000000000001";
const userB = "64a000000000000000000002";
const now = new Date("2026-12-07T00:00:00.000Z");
const profileInput: HealthProfileInput = {
  age: 28,
  gender: "other",
  heightCm: 168,
  weightKg: 64,
  targetWeightKg: 62,
  activityLevel: "moderate",
  healthGoal: "maintenance",
  dailyWaterTargetMl: 2200,
  dailyStepTarget: 8000,
};

type Row = Record<string, unknown> & { userId: string };
const query = <T>(value: () => T) => ({ exec: async () => value() });

test("HealthProfile remains isolated when two users share one database", async (t) => {
  const rows = new Map<string, Row>();
  t.mock.method(HealthProfileModel, "findOne", (filter: { userId: string }) =>
    query(() => rows.get(filter.userId) ?? null));
  t.mock.method(HealthProfileModel, "findOneAndUpdate", (
    filter: { userId: string },
    update: { $set: Row; $setOnInsert?: Row },
    options: { upsert?: boolean },
  ) => query(() => {
    const existing = rows.get(filter.userId);
    if (!existing && !options.upsert) return null;
    const row = existing ?? {
      _id: { toString: () => `profile-${filter.userId}` },
      userId: filter.userId,
      createdAt: now,
      updatedAt: now,
      ...update.$setOnInsert,
    };
    Object.assign(row, update.$set, { updatedAt: now });
    rows.set(filter.userId, row);
    return row;
  }));

  const profileA = await createOrUpdateHealthProfile(userA, profileInput);
  assert.equal(profileA.weightKg, 64);
  assert.equal(await getHealthProfile(userB), null);
  assert.equal(await updateHealthProfile(userB, { weightKg: 90 }), null);
  assert.equal((await getHealthProfile(userA))?.weightKg, 64);

  await createOrUpdateHealthProfile(userB, { ...profileInput, weightKg: 75 });
  await updateHealthProfile(userB, { weightKg: 76 });
  assert.equal((await getHealthProfile(userA))?.weightKg, 64);
  assert.equal((await getHealthProfile(userB))?.weightKg, 76);
  assert.deepEqual([...rows.keys()].sort(), [userA, userB]);
});

test("JWT subject is the only owner source and injected userId is rejected", async () => {
  const previousSecret = process.env.JWT_SECRET;
  const previousExpiry = process.env.JWT_EXPIRES_IN;
  process.env.JWT_SECRET = "multi-user-isolation-test-secret";
  process.env.JWT_EXPIRES_IN = "5m";
  try {
    const tokenA = createAccessToken(userA);
    const tokenB = createAccessToken(userB);
    assert.notEqual(tokenA, tokenB);
    assert.equal(verifyAccessToken(tokenA), userA);
    assert.equal(verifyAccessToken(tokenB), userB);
    assert.throws(() => verifyAccessToken(`${tokenA.slice(0, -1)}x`));
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    if (previousExpiry === undefined) delete process.env.JWT_EXPIRES_IN;
    else process.env.JWT_EXPIRES_IN = previousExpiry;
  }

  const injected = { userId: userB };
  assert.equal(createActivitySchema.safeParse({
    ...injected, title: "Walk", category: "cardio", startedAt: "2026-12-07T08:00:00+07:00",
    timeZone: "Asia/Ho_Chi_Minh", durationMinutes: 30, caloriesBurned: 100,
    calorieSource: "estimated", clientRequestId: "activity-a",
  }).success, false);
  assert.equal(createMealSchema.safeParse({
    ...injected, type: "breakfast", title: "Breakfast", occurredAt: "2026-12-07T08:00:00+07:00",
    timeZone: "Asia/Ho_Chi_Minh", completed: true, items: [], clientRequestId: "meal-a",
  }).success, false);
  assert.equal(createWaterSchema.safeParse({
    ...injected, occurredAt: "2026-12-07T08:00:00+07:00", timeZone: "Asia/Ho_Chi_Minh",
    amountMl: 250, clientRequestId: "water-a",
  }).success, false);
  assert.equal(createSleepSchema.safeParse({
    ...injected, startedAt: "2026-12-06T23:00:00+07:00", endedAt: "2026-12-07T07:00:00+07:00",
    timeZone: "Asia/Ho_Chi_Minh", clientRequestId: "sleep-a",
  }).success, false);
  assert.equal(conversationBody.safeParse({ ...injected, clientRequestId: "conversation-a" }).success, false);
  assert.equal(messageBody.safeParse({
    ...injected, clientRequestId: "message-a", content: "Hello",
  }).success, false);
  assert.equal(consentBody.safeParse({ ...injected, aiProcessingConsent: true }).success, false);
});

test("HealthProfile controller reads identity from authenticated request only", async () => {
  let status = 0;
  let body: unknown;
  const response = {
    status(code: number) { status = code; return this; },
    json(value: unknown) { body = value; return this; },
  } as unknown as Response;

  await getProfile({ body: { userId: userA } } as Request, response);
  assert.equal(status, 401);
  assert.deepEqual(body, { success: false, message: "Unauthorized" });
});
