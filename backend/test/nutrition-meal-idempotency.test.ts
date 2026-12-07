import assert from "node:assert/strict";
import { test } from "node:test";
import NutritionMealModel from "../src/models/NutritionMeal.js";
import { createMealSchema, patchMealSchema } from "../src/controllers/nutrition.validation.js";
import { createMeal, deleteMeal, getDailyNutrition, updateMeal } from "../src/services/nutrition.service.js";
import NutritionWaterLogModel from "../src/models/NutritionWaterLog.js";
import UserModel from "../src/models/User.js";
import { once } from "node:events";
import jwt from "jsonwebtoken";
import app from "../src/app.js";

const request = {
  title: "Test meal",
  type: "lunch",
  occurredAt: "2026-11-29T05:00:00.000Z",
  timeZone: "Asia/Ho_Chi_Minh",
  clientRequestId: "retry-test",
};

const chicken = {
  itemId: "chicken", name: "Test chicken", servingSize: "100 g", servingMultiplier: 1.5,
  nutritionPerServing: { calories: 165, proteinG: 31, carbsG: 0, fatG: 3.6 },
};

const acceptanceRice = {
  itemId: "rice", catalogFoodId: "usda-168878", name: "Cơm trắng nấu chín",
  servingSize: "100 g", servingMultiplier: 1, category: "Cơm và ngũ cốc",
  nutritionPerServing: { calories: 130, proteinG: 2.69, carbsG: 28.17, fatG: 0.28 },
};

const acceptanceChicken = {
  itemId: "chicken", catalogFoodId: "usda-171477", name: "Ức gà nướng, bỏ da",
  servingSize: "100 g", servingMultiplier: 1, category: "Thịt và gia cầm",
  nutritionPerServing: { calories: 165, proteinG: 31.02, carbsG: 0, fatG: 3.57 },
};

test("Meal validation accepts one, two, three, and repeated catalog foods with exact acceptance totals", () => {
  for (const items of [
    [acceptanceRice],
    [acceptanceRice, acceptanceChicken],
    [acceptanceRice, acceptanceChicken, { ...acceptanceRice, itemId: "rice-2" }],
    [acceptanceRice, { ...acceptanceRice, itemId: "rice-3" }],
  ]) assert.equal(createMealSchema.safeParse({ ...request, items }).success, true);

  const totals = [acceptanceRice, acceptanceChicken].reduce((sum, item) => ({
    calories: sum.calories + item.nutritionPerServing.calories * item.servingMultiplier,
    proteinG: sum.proteinG + item.nutritionPerServing.proteinG * item.servingMultiplier,
    carbsG: sum.carbsG + item.nutritionPerServing.carbsG * item.servingMultiplier,
    fatG: sum.fatG + item.nutritionPerServing.fatG * item.servingMultiplier,
  }), { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 });
  assert.deepEqual(Object.fromEntries(Object.entries(totals).map(([key, value]) =>
    [key, Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000])),
  { calories: 295, proteinG: 33.71, carbsG: 28.17, fatG: 3.85 });
  assert.equal(createMealSchema.safeParse({ ...request, items: [{ ...acceptanceRice, servingMultiplier: 0 }] }).success, false);
  assert.equal(createMealSchema.safeParse({ ...request, items: [{ ...acceptanceRice, catalogFoodId: "" }] }).success, false);
});

test("Meal request IDs are scoped to a user and only accepted on create", () => {
  assert.ok(NutritionMealModel.schema.indexes().some(([fields, options]) =>
    fields.userId === 1 && fields.clientRequestId === 1 && options.unique === true &&
    options.partialFilterExpression?.clientRequestId?.$type === "string"));
  assert.equal(createMealSchema.safeParse(request).success, true);
  assert.equal(createMealSchema.safeParse({ ...request, clientRequestId: undefined }).success, true);
  assert.equal(patchMealSchema.safeParse({ clientRequestId: request.clientRequestId }).success, false);
});

test("Concurrent identical creates replay one meal and changed contents conflict", async (t) => {
  const rows = new Map<string, Record<string, unknown>>();
  let id = 0;
  const key = (fields: Record<string, unknown>) => JSON.stringify([fields.userId, fields.clientRequestId]);
  t.mock.method(NutritionMealModel, "init", async () => NutritionMealModel);
  t.mock.method(NutritionMealModel, "create", async (fields: Record<string, unknown>) => {
    const rowKey = fields.clientRequestId ? key(fields) : `legacy:${id}`;
    if (rows.has(rowKey)) throw Object.assign(new Error("duplicate"), { code: 11000 });
    const row = { _id: String(++id), ...fields };
    rows.set(rowKey, row);
    return row;
  });
  t.mock.method(NutritionMealModel, "findOne", (fields: Record<string, unknown>) => ({
    lean: () => ({ exec: async () => rows.get(key(fields)) ?? null }),
  }));

  const payload = createMealSchema.parse({ ...request, items: [chicken, { ...chicken, itemId: "second", servingMultiplier: 0.75 }] });
  const results = await Promise.all([createMeal("owner-a", payload), createMeal("owner-a", payload)]);
  assert.deepEqual(results.map((result) => result.kind).sort(), ["created", "replayed"]);
  assert.equal(rows.size, 1);
  const [record] = rows.values();
  record.title = "Edited after creation";
  assert.equal((await createMeal("owner-a", payload)).kind, "replayed");
  assert.equal((await createMeal("owner-a", { ...payload, title: "Different request" })).kind, "conflict");
  assert.equal((await createMeal("owner-b", payload)).kind, "created");
  assert.equal((await createMeal("owner-a", { ...payload, clientRequestId: undefined })).kind, "created");
  assert.equal(rows.size, 3);
});

test("Meal CRUD preserves fractional item totals and excludes unfinished and other-account meals", async (t) => {
  const rows: Record<string, unknown>[] = [
    { _id: "meal-a", userId: "owner-a", localDate: "2026-11-29", ...createMealSchema.parse(request),
      items: [chicken, { ...chicken, itemId: "side", servingMultiplier: 0.75 }], completed: true },
    { _id: "meal-b", userId: "owner-b", localDate: "2026-11-29", ...createMealSchema.parse(request),
      items: [chicken], completed: true },
  ];
  const query = <T>(read: () => T) => ({ sort() { return this; }, select() { return this; }, lean() { return this; }, exec: async () => read() });
  const matches = (row: Record<string, unknown>, filter: Record<string, unknown>) =>
    Object.entries(filter).every(([key, value]) => row[key] === value);
  t.mock.method(UserModel, "findById", () => query(() => ({ __v: 0 })));
  t.mock.method(NutritionWaterLogModel, "find", () => query(() => []));
  t.mock.method(NutritionMealModel, "find", (filter: Record<string, unknown>) =>
    query(() => rows.filter((row) => matches(row, filter))));
  t.mock.method(NutritionMealModel, "findOneAndUpdate", (filter: Record<string, unknown>, update: { $set: object }) =>
    query(() => {
      const row = rows.find((item) => matches(item, filter));
      return row ? Object.assign(row, update.$set) : null;
    }));
  t.mock.method(NutritionMealModel, "deleteOne", (filter: Record<string, unknown>) => query(() => {
    const index = rows.findIndex((row) => matches(row, filter));
    if (index === -1) return { deletedCount: 0 };
    rows.splice(index, 1);
    return { deletedCount: 1 };
  }));
  for (const servingMultiplier of [0, -1, NaN, Infinity]) {
    assert.equal(patchMealSchema.safeParse({ items: [{ ...chicken, servingMultiplier }] }).success, false);
  }
  const daily = (date = "2026-11-29") => getDailyNutrition("owner-a", date);
  assert.equal((await daily()).summary.caloriesConsumed, 371.25);
  assert.equal((await daily("2026-11-28")).summary.caloriesConsumed, 0);
  await updateMeal("owner-a", "meal-a", { completed: false });
  assert.equal((await daily()).summary.caloriesConsumed, 0);
  await updateMeal("owner-a", "meal-a", { type: "breakfast", title: "New title", completed: true,
    items: [{ ...chicken, servingMultiplier: 1.2 }] });
  const edited = await daily();
  assert.equal(edited.meals[0].title, "New title");
  assert.equal(edited.meals[0].items.length, 1);
  assert.equal(edited.summary.caloriesConsumed, 198);
  assert.equal(await deleteMeal("owner-b", "meal-a"), false);
  assert.equal(await deleteMeal("owner-a", "meal-a"), true);
  assert.equal((await daily()).summary.caloriesConsumed, 0);
});

test("Nutrition HTTP accepts fractional servings and preserves owner and retry behavior without a database", async (t) => {
  const owner = "64a000000000000000000001";
  const other = "64a000000000000000000002";
  const id = "64b000000000000000000001";
  const secret = "meal-loopback-test-only";
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  let row: Record<string, unknown> | undefined;
  const query = <T>(read: () => T) => ({ sort() { return this; }, select() { return this; }, lean() { return this; }, exec: async () => read() });
  const owned = (filter: Record<string, unknown>) => row && Object.entries(filter).every(([key, value]) => row?.[key] === value) ? row : null;
  t.mock.method(UserModel, "exists", async () => true);
  t.mock.method(UserModel, "findById", () => query(() => ({ __v: 0 })));
  t.mock.method(NutritionWaterLogModel, "find", () => query(() => []));
  t.mock.method(NutritionMealModel, "init", async () => NutritionMealModel);
  t.mock.method(NutritionMealModel, "create", async (fields: Record<string, unknown>) => {
    if (row) throw Object.assign(new Error("duplicate"), { code: 11000 });
    row = { ...fields, _id: id, createdAt: new Date(), updatedAt: new Date() };
    return row;
  });
  t.mock.method(NutritionMealModel, "findOne", (filter: Record<string, unknown>) => query(() => owned(filter)));
  t.mock.method(NutritionMealModel, "find", (filter: Record<string, unknown>) =>
    query(() => owned(filter) ? [row] : []));
  const server = app.listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const call = (path: string, user?: string, body?: object) => fetch(
    `http://127.0.0.1:${address.port}/api/nutrition${path}`,
    { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json",
      ...(user ? { Authorization: `Bearer ${jwt.sign({ sub: user }, secret)}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}) },
  );
  const body = { ...request, occurredAt: "2026-11-29T23:00:00Z", completed: true,
    items: [{ ...chicken, servingMultiplier: 1.25 }] };
  assert.equal((await call("/meals", undefined, body)).status, 401);
  assert.equal((await call("/meals", owner, body)).status, 201);
  assert.equal((await call("/meals", owner, body)).status, 200);
  assert.equal((await call("/meals", owner, { ...body, title: "Conflict" })).status, 409);
  assert.equal((await call(`/meals/${id}`, other)).status, 404);
  const daily = await call("/daily?date=2026-11-30", owner);
  assert.equal(daily.status, 200);
  const { data } = await daily.json() as { data: { summary: { caloriesConsumed: number }; meals: { localDate: string }[] } };
  assert.equal(data.summary.caloriesConsumed, 206.25);
  assert.equal(data.meals[0].localDate, "2026-11-30");
});
