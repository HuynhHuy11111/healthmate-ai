import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request, Response } from "express";
import ActivityRecordModel from "../src/models/ActivityRecord.js";
import DailyStepLogModel from "../src/models/DailyStepLog.js";
import { authenticate } from "../src/middleware/auth.middleware.js";
import * as controller from "../src/controllers/activity.controller.js";
import {
  activityDateQuery, activityStepsSchema, createActivitySchema, patchActivitySchema,
} from "../src/controllers/activity.validation.js";
import * as activity from "../src/services/activity.service.js";

const payload = {
  title: "Run", category: "cardio", startedAt: "2026-11-29T18:00:00Z",
  timeZone: "Asia/Ho_Chi_Minh", durationMinutes: 30, caloriesBurned: 180,
  calorieSource: "estimated", distanceKm: 3, steps: 123, clientRequestId: "run-1",
};
const day = "2026-11-30";
const stepInput = {
  localDate: day, timeZone: payload.timeZone, source: "device", steps: 2000,
  observedAt: "2026-11-30T01:00:00Z",
};
const reply = () => {
  const state = { status: 0, body: undefined as unknown };
  const res = {
    status(code: number) { state.status = code; return this; },
    json(body: unknown) { state.body = body; },
  } as unknown as Response;
  return { state, res };
};

test("strict validation rejects invalid activity, step, date and ownership fields", () => {
  assert.ok(createActivitySchema.safeParse(payload).success);
  for (const invalid of [
    { category: "other" }, { durationMinutes: -1 }, { durationMinutes: 1.2 },
    { caloriesBurned: -1 }, { caloriesBurned: Infinity }, { timeZone: "Invalid/Zone" },
    { timeZone: "+07:00" }, { startedAt: "invalid" }, { userId: "b" },
    { clientRequestId: undefined }, { localDate: day }, { updatedAt: new Date() },
  ]) assert.equal(createActivitySchema.safeParse({ ...payload, ...invalid }).success, false);
  assert.equal(activityDateQuery.safeParse({ date: "2026-02-30" }).success, false);
  assert.equal(activityStepsSchema.safeParse({ ...stepInput, steps: 2.5 }).success, false);
  assert.equal(patchActivitySchema.safeParse({}).success, false);
  assert.equal(patchActivitySchema.safeParse({ clientRequestId: "other" }).success, false);
  for (const distanceKm of [-1, 0, NaN, Infinity, "3.8", "abc"]) {
    assert.equal(createActivitySchema.safeParse({ ...payload, distanceKm }).success, false);
    assert.equal(patchActivitySchema.safeParse({ distanceKm }).success, false);
  }
  assert.equal(createActivitySchema.safeParse({ ...payload, distanceKm: null }).success, false);
  assert.equal(patchActivitySchema.safeParse({ distanceKm: null }).success, true);
});

test("authentication rejects missing and malformed JWT; controller validates ID and local day", async () => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "activity-test-only";
  try {
    for (const header of [undefined, "Bearer malformed"]) {
      const { state, res } = reply();
      await authenticate({ header: () => header } as unknown as Request, res, () => assert.fail("Authorized"));
      assert.equal(state.status, 401);
    }
  } finally {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  }
  const { state, res } = reply();
  await controller.getRecord({ auth: { userId: "a" }, params: { recordId: "bad" }, query: {} } as unknown as Request, res);
  assert.equal(state.status, 400);
  await controller.putSteps({ auth: { userId: "a" }, body: { ...stepInput, localDate: "2026-11-29" }, query: {} } as Request, res);
  assert.equal(state.status, 400);
});

type Row = Record<string, unknown>;
const duplicate = () => Object.assign(new Error("duplicate key"), { code: 11000 });
const matches = (row: Row, filter: Row) => Object.entries(filter).every(([key, value]) => {
  const current = row[key];
  if (value instanceof Date && current instanceof Date) return value.getTime() === current.getTime();
  if (value && typeof value === "object" && "$lt" in value) {
    return current instanceof Date && value.$lt instanceof Date && current.getTime() < value.$lt.getTime();
  }
  if (value && typeof value === "object" && "$in" in value && Array.isArray(value.$in)) return value.$in.includes(current);
  return current === value;
});
const query = <T>(read: () => T) => ({
  sort() { return this; }, lean() { return this; }, async exec() { return read(); },
});

test("Activity and steps persistence logic with mocked model queries", async (t) => {
  const records: Row[] = [];
  const steps: Row[] = [];
  let nextId = 0;
  for (const [model, rows, fields] of [
    [ActivityRecordModel, records, "clientRequestId"],
    [DailyStepLogModel, steps, "localDate"],
  ] as const) {
    const insert = (value: Row) => {
      if (rows.some((row) => row.userId === value.userId && row[fields] === value[fields])) throw duplicate();
      const row = { _id: String(++nextId), ...value };
      rows.push(row);
      return row;
    };
    t.mock.method(model, "init", async () => model);
    t.mock.method(model, "create", async (value: Row) => insert(value));
    t.mock.method(model, "find", (filter: Row) => query(() => rows.filter((row) => matches(row, filter))));
    t.mock.method(model, "findOne", (filter: Row) => query(() => rows.find((row) => matches(row, filter)) ?? null));
    t.mock.method(model, "findOneAndUpdate", (
      filter: Row, update: { $set: Row; $setOnInsert?: Row; $unset?: Row }, options: { upsert?: boolean },
    ) => query(() => {
      const row = rows.find((entry) => matches(entry, filter));
      if (row) {
        Object.assign(row, update.$set);
        for (const key of Object.keys(update.$unset ?? {})) delete row[key];
        return row;
      }
      return options.upsert ? insert({ ...update.$setOnInsert, ...update.$set }) : null;
    }));
    t.mock.method(model, "deleteOne", (filter: Row) => query(() => {
      const index = rows.findIndex((row) => matches(row, filter));
      if (index === -1) return { deletedCount: 0 };
      rows.splice(index, 1);
      return { deletedCount: 1 };
    }));
  }

  const input = createActivitySchema.parse(payload);
  const pair = await Promise.all([activity.createActivity("a", input), activity.createActivity("a", input)]);
  assert.deepEqual(pair.map((result) => result.kind).sort(), ["created", "replayed"]);
  assert.equal((await activity.createActivity("a", { ...input, title: "Other" })).kind, "conflict");
  assert.equal((await activity.createActivity("b", input)).kind, "created");
  const recordId = String(records[0]._id);
  assert.equal(await activity.getActivity("b", recordId), null);
  assert.equal(await activity.updateActivity("b", recordId, { durationMinutes: 40 }), null);
  assert.equal(await activity.deleteActivity("b", recordId), false);
  assert.equal((await activity.updateActivity("a", recordId, { timeZone: "UTC" }))?.localDate, "2026-11-29");
  assert.equal((await activity.updateActivity("a", recordId, { timeZone: payload.timeZone, durationMinutes: 40 }))?.localDate, day);
  assert.equal((await activity.createActivity("a", input)).kind, "replayed");

  const first = activityStepsSchema.parse(stepInput);
  const newer = activityStepsSchema.parse({ ...stepInput, steps: 3500, observedAt: "2026-11-30T02:00:00Z" });
  assert.equal((await activity.upsertDailySteps("a", first)).applied, true);
  assert.equal((await activity.upsertDailySteps("a", newer)).stepLog.steps, 3500);
  assert.equal((await activity.upsertDailySteps("a", newer)).applied, false);
  assert.equal((await activity.upsertDailySteps("a", first)).stepLog.steps, 3500);
  assert.equal(steps.length, 1);
  assert.deepEqual((await activity.getDailyActivity("a", day)).summary, {
    steps: 3500, caloriesBurned: 180, totalDurationMinutes: 40, totalDistanceKm: 3, activityCount: 1,
  });
  const weekly = await activity.getWeeklyActivity("a", day);
  assert.equal(weekly.length, 7);
  assert.equal(weekly[0].localDate, "2026-11-24");
  assert.ok(weekly.slice(0, 6).every((entry) => entry.activityCount === 0 && entry.steps === 0));
  assert.equal(weekly[6].caloriesBurned, 180);
  assert.equal(await activity.deleteActivity("a", recordId), true);
  assert.equal((await activity.getDailyActivity("a", day)).summary.caloriesBurned, 0);
  assert.deepEqual(await activity.getDailyActivity("a", "2026-11-29"), {
    records: [], stepLog: null,
    summary: { steps: 0, caloriesBurned: 0, totalDurationMinutes: 0, totalDistanceKm: 0, activityCount: 0 },
  });

  const auditOwner = "audit";
  const auditRecords = [
    { title: "Chạy bộ", durationMinutes: 15, caloriesBurned: 135 },
    { title: "Đi bộ nhanh", durationMinutes: 15, caloriesBurned: 68 },
    { title: "Chạy bộ công viên", durationMinutes: 30, caloriesBurned: 260, distanceKm: 3.8 },
    { title: "Tập kháng lực", durationMinutes: 40, caloriesBurned: 225, category: "strength" },
  ];
  for (const [index, record] of auditRecords.entries()) {
    const result = await activity.createActivity(auditOwner, createActivitySchema.parse({
      ...payload, distanceKm: undefined, ...record, clientRequestId: `audit-${index}`,
    }));
    assert.equal(result.kind, "created");
  }
  const daily = await activity.getDailyActivity(auditOwner, day);
  assert.equal(daily.records.length, 4);
  assert.ok(daily.records.every((record) => record.localDate === day));
  assert.equal(daily.records.filter((record) => record.distanceKm !== undefined).length, 1);
  assert.deepEqual(daily.summary, {
    steps: 0, caloriesBurned: 688, totalDurationMinutes: 100, totalDistanceKm: 3.8, activityCount: 4,
  });
  const parkRun = daily.records.find((record) => record.title === "Chạy bộ công viên");
  assert.ok(parkRun);
  const extra = await activity.createActivity(auditOwner, createActivitySchema.parse({
    ...payload, durationMinutes: 10, caloriesBurned: 20, distanceKm: undefined, clientRequestId: "audit-extra",
  }));
  assert.equal(extra.kind, "created");
  assert.equal((await activity.getDailyActivity(auditOwner, day)).summary.totalDurationMinutes, 110);
  await activity.updateActivity(auditOwner, parkRun.id, { durationMinutes: 35, distanceKm: 4.2 });
  const edited = await activity.getDailyActivity(auditOwner, day);
  assert.equal(edited.summary.totalDurationMinutes, 115);
  assert.equal(edited.summary.totalDistanceKm, 4.2);
  await activity.updateActivity(auditOwner, parkRun.id, { timeZone: "UTC" });
  assert.equal((await activity.getDailyActivity(auditOwner, day)).summary.totalDurationMinutes, 80);
  assert.equal((await activity.getDailyActivity(auditOwner, day)).summary.totalDistanceKm, 0);
  const previousDay = await activity.getDailyActivity(auditOwner, "2026-11-29");
  assert.equal(previousDay.summary.totalDurationMinutes, 35);
  assert.equal(previousDay.summary.totalDistanceKm, 4.2);
  assert.equal((await activity.getDailyActivity("b", "2026-11-29")).summary.activityCount, 0);
  assert.equal(await activity.deleteActivity(auditOwner, parkRun.id), true);
  assert.equal((await activity.getDailyActivity(auditOwner, "2026-11-29")).summary.totalDurationMinutes, 0);

  const distanceOwner = "distance-audit";
  const distanceRecords = [
    { title: "Running", category: "cardio", distanceKm: 3.8 },
    { title: "Brisk Walk", category: "cardio", distanceKm: 2.5 },
    { title: "Cycling", category: "cardio", distanceKm: 12.5 },
    { title: "Gym", category: "strength" },
    { title: "Yoga", category: "flexibility" },
  ];
  for (const [index, fields] of distanceRecords.entries()) {
    const input = createActivitySchema.parse({
      ...payload, distanceKm: undefined, ...fields, clientRequestId: `distance-${index}`,
    });
    assert.equal((await activity.createActivity(distanceOwner, input)).kind, "created");
    assert.equal((await activity.createActivity(distanceOwner, input)).kind, "replayed");
  }
  const initial = await activity.getDailyActivity(distanceOwner, day);
  assert.equal(initial.summary.totalDistanceKm, 18.8);
  assert.equal(initial.records.length, 5);
  assert.ok(initial.records.filter((record) => ["Gym", "Yoga"].includes(record.title))
    .every((record) => record.distanceKm === undefined));
  const run = initial.records.find((record) => record.title === "Running");
  const cycling = initial.records.find((record) => record.title === "Cycling");
  assert.ok(run && cycling);
  assert.equal((await activity.updateActivity(distanceOwner, run.id, { distanceKm: 5 }))?.distanceKm, 5);
  assert.equal((await activity.getDailyActivity(distanceOwner, day)).summary.totalDistanceKm, 20);
  assert.ok(await activity.updateActivity(distanceOwner, run.id, { distanceKm: null }));
  assert.equal((await activity.getActivity(distanceOwner, run.id))?.distanceKm, undefined);
  assert.equal((await activity.getDailyActivity(distanceOwner, day)).summary.totalDistanceKm, 15);
  assert.equal(await activity.deleteActivity(distanceOwner, cycling.id), true);
  assert.equal((await activity.getDailyActivity(distanceOwner, day)).summary.totalDistanceKm, 2.5);
  assert.equal((await activity.getWeeklyActivity(distanceOwner, day)).at(-1)?.totalDistanceKm, 2.5);
});

test("declares partial unique activity request index and unique daily step index", () => {
  assert.ok(ActivityRecordModel.schema.indexes().some(([fields, options]) =>
    fields.userId === 1 && fields.clientRequestId === 1 && options.unique === true &&
    options.partialFilterExpression?.clientRequestId?.$type === "string"));
  assert.ok(DailyStepLogModel.schema.indexes().some(([fields, options]) =>
    fields.userId === 1 && fields.localDate === 1 && options.unique === true));
});
