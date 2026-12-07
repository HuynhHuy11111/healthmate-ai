import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request, Response } from "express";
import SleepRecordModel from "../src/models/SleepRecord.js";
import { createSleepSchema } from "../src/controllers/sleep.validation.js";
import * as controller from "../src/controllers/sleep.controller.js";

const owner = "64a000000000000000000001";
const other = "64a000000000000000000002";
const id = "64b000000000000000000001";
const date = "2026-11-30";
const payload = {
  startedAt: "2026-11-29T16:15:00.000Z", endedAt: "2026-11-29T23:45:00.000Z",
  timeZone: "Asia/Ho_Chi_Minh", clientRequestId: "sleep-1", quality: "good", note: "test",
};

test("Sleep schema derives duration and local wake date and rejects invalid documents", async () => {
  const input = { ...createSleepSchema.parse(payload), userId: owner, createRequestHash: "test" };
  const overnight = new SleepRecordModel({ ...input, durationMinutes: 99, localDate: "2026-11-29" });
  await overnight.validate();
  assert.equal(overnight.durationMinutes, 450);
  assert.equal(overnight.localDate, date);
  const daytime = new SleepRecordModel({ ...input, startedAt: new Date("2026-11-29T23:15:00Z") });
  await daytime.validate();
  assert.equal(daytime.durationMinutes, 30);
  for (const overrides of [
    { timeZone: "Invalid/Zone" }, { endedAt: new Date(0) }, { userId: undefined }, { startedAt: "bad" },
  ]) await assert.rejects(new SleepRecordModel({ ...input, ...overrides }).validate());
  assert.throws(() => new SleepRecordModel({ ...input, stages: [] }));
  assert.ok(SleepRecordModel.schema.indexes().some(([keys, opts]) => keys.userId === 1 &&
    keys.clientRequestId === 1 && opts.unique));
});

type Row = Record<string, unknown>;
const query = <T>(read: () => T) => ({ sort() { return this; }, lean() { return this; }, exec: async () => read() });
const matches = (row: Row, filter: Row) => Object.entries(filter).every(([key, value]) => {
  if (value instanceof Date) return +value === +(row[key] as Date);
  if (value && typeof value === "object" && "$in" in value && Array.isArray(value.$in)) return value.$in.includes(row[key]);
  return row[key] === value;
});

test("Sleep controllers handle six endpoints with owner scoping, replay and derived summaries", async (t) => {
  const rows: Row[] = [];
  t.mock.method(SleepRecordModel, "init", async () => SleepRecordModel);
  t.mock.method(SleepRecordModel, "create", async (row: Row) => {
    if (rows.some((existing) => matches(existing, { userId: row.userId, clientRequestId: row.clientRequestId }))) {
      throw Object.assign(new Error("duplicate"), { code: 11000 });
    }
    const record = { ...row, _id: id, createdAt: new Date(), updatedAt: new Date() };
    rows.push(record);
    return record;
  });
  t.mock.method(SleepRecordModel, "find", (filter: Row) => query(() => rows.filter((row) => matches(row, filter))));
  t.mock.method(SleepRecordModel, "findOne", (filter: Row) => query(() => rows.find((row) => matches(row, filter))));
  t.mock.method(SleepRecordModel, "findOneAndUpdate", (filter: Row, update: { $set: Row; $unset: Row }) => query(() => {
    const row = rows.find((item) => matches(item, filter));
    if (!row) return null;
    for (const [key, value] of Object.entries(update.$set)) if (value !== undefined) row[key] = value;
    for (const key of Object.keys(update.$unset)) delete row[key];
    return row;
  }));
  t.mock.method(SleepRecordModel, "deleteOne", (filter: Row) => query(() => {
    const index = rows.findIndex((row) => matches(row, filter));
    if (index < 0) return { deletedCount: 0 };
    rows.splice(index, 1);
    return { deletedCount: 1 };
  }));

  const call = async (action: (req: Request, res: Response) => Promise<void>, input: Row = {}) => {
    let status = 0;
    let data: unknown;
    const res = { status(code: number) { status = code; return this; }, json(value: { data?: unknown }) { data = value.data; } };
    await action({ query: {}, params: { recordId: id }, auth: { userId: owner }, ...input } as unknown as Request,
      res as unknown as Response);
    return { status, data };
  };
  assert.equal((await call(controller.postRecord, { auth: undefined, body: payload })).status, 401);
  assert.equal((await call(controller.postRecord, { body: { ...payload, userId: other } })).status, 400);
  assert.equal((await call(controller.postRecord, { body: payload })).status, 201);
  assert.equal((await call(controller.postRecord, { body: payload })).status, 200);
  assert.equal((await call(controller.postRecord, { body: { ...payload, note: "different" } })).status, 409);
  assert.equal(rows.length, 1);
  const daily = await call(controller.getDaily, { query: { date } });
  assert.deepEqual((daily.data as { summary: unknown }).summary, { totalSleepMinutes: 450, totalSleepHours: 7.5, recordsCount: 1 });
  const weekly = await call(controller.getWeekly, { query: { date } });
  const { days } = weekly.data as { days: { localDate: string; totalSleepMinutes: number }[] };
  assert.equal(days.length, 7);
  assert.equal(days[6].localDate, date);
  assert.equal(days[6].totalSleepMinutes, 450);
  assert.ok(days.slice(0, 6).every((day) => day.totalSleepMinutes === 0));
  assert.equal((await call(controller.getRecord)).status, 200);
  for (const action of [controller.patchRecord, controller.deleteRecord, controller.getRecord]) {
    const body = action === controller.patchRecord ? { note: "not owned" } : undefined;
    assert.equal((await call(action, { auth: { userId: other }, body })).status, 404);
  }
  assert.equal((await call(controller.patchRecord, { body: { endedAt: "2026-11-29T15:00:00Z" } })).status, 400);
  assert.equal((await call(controller.patchRecord, { body: { endedAt: "2026-11-29T19:45:00Z", note: null } })).status, 200);
  assert.equal(rows[0].durationMinutes, 210);
  assert.equal(rows[0].localDate, "2026-11-30");
  assert.equal(rows[0].note, undefined);
  assert.equal((await call(controller.patchRecord, { body: { timeZone: "UTC" } })).status, 200);
  assert.equal(rows[0].localDate, "2026-11-29");
  assert.equal((await call(controller.deleteRecord)).status, 200);
  assert.equal(rows.length, 0);
});
