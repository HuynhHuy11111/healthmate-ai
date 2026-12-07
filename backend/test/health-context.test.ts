import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { Request, Response as ExpressResponse } from "express";
import jwt from "jsonwebtoken";
import { readChatAiConfig } from "../src/config/chatAi.js";
import { chatController } from "../src/controllers/chat.controller.js";
import { authenticate } from "../src/middleware/auth.middleware.js";
import ChatConsent from "../src/models/ChatConsent.js";
import ChatConversation from "../src/models/ChatConversation.js";
import ChatMessage from "../src/models/ChatMessage.js";
import { deriveSleepFields } from "../src/models/SleepRecord.js";
import UserModel from "../src/models/User.js";
import { ChatService } from "../src/services/chat.service.js";
import { getChatConsent, updateChatConsent } from "../src/services/chatConsent.service.js";
import {
  buildHealthContext,
  healthContextSources,
  identifyHealthIntent,
} from "../src/services/healthContext.service.js";
import { MockAIProvider } from "../src/services/mockAiProvider.js";
import { OllamaProvider } from "../src/services/ollamaProvider.js";

type Sources = NonNullable<Parameters<typeof buildHealthContext>[1]>;
type Row = Record<string, unknown>;

const userA = "64a000000000000000000001";
const userB = "64a000000000000000000002";
const base = {
  userId: userA,
  timeZone: "Asia/Ho_Chi_Minh",
  now: new Date("2026-11-29T23:45:00Z"), // 2026-11-30 06:45 in Asia/Ho_Chi_Minh
  permitted: true,
};
const cast = <T>(value: unknown): T => value as T;
const contextInput = (question: string) => ({ ...base, question });

function createMockSources() {
  const calls: string[][] = [];
  const nutrition: Sources["nutrition"] = async (owner, date) => {
    calls.push(["nutrition", owner, date]);
    return cast({
      meals: [
        {
          id: "64b000000000000000000011",
          completed: true,
          type: "breakfast",
          items: [{ name: "Ức gà áp chảo user@example.com 64b000000000000000000099" }, { name: "Cơm trắng" }],
        },
        {
          id: "64b000000000000000000012",
          completed: false,
          type: "dinner",
          items: [{ name: "secret unfinished meal" }],
        },
      ],
      waterLogs: [{ id: "64b000000000000000000002", amountMl: 500 }],
      waterRevision: 3,
      summary: { caloriesConsumed: 412.5, proteinG: 46.5, carbsG: 42, fatG: 5.4, waterConsumedMl: 500 },
    });
  };
  const activity: Sources["activity"] = async (owner, date) => {
    calls.push(["activity", owner, date]);
    return cast({
      records: [
        {
          id: "64b000000000000000000021",
          title: "Đi bộ công viên",
          distanceKm: 3.5,
          steps: 600, // Must NOT be added on top of DailyStepLog.steps
          durationMinutes: 45,
          caloriesBurned: 150,
          notes: "private workout note",
        },
      ],
      stepLog: { id: "64b000000000000000000022", steps: 2000 },
      summary: { steps: 2000, totalDurationMinutes: 45, caloriesBurned: 150, totalDistanceKm: 3.5, activityCount: 1 },
    });
  };
  const sleep: Sources["sleep"] = async (owner, date) => {
    calls.push(["sleep", owner, date]);
    // 23:15 on 29/11 to 06:45 on 30/11 in Asia/Ho_Chi_Minh = 450 minutes, wakeUpDate 2026-11-30
    const overnight = deriveSleepFields(
      new Date("2026-11-29T16:15:00Z"),
      new Date("2026-11-29T23:45:00Z"),
      base.timeZone,
    )!;
    const records = date === overnight.localDate
      ? [{ id: "64b000000000000000000031", ...overnight, note: "private sleep note" }]
      : [];
    return cast({
      localDate: date,
      records,
      summary: {
        recordsCount: records.length,
        totalSleepMinutes: records.length ? overnight.durationMinutes : 0,
        totalSleepHours: records.length ? overnight.durationMinutes / 60 : 0,
      },
    });
  };
  const profile: Sources["profile"] = async (owner) => {
    calls.push(["profile", owner]);
    return cast({
      id: "64b000000000000000000041",
      dailyCalorieTarget: 2100,
      dailyWaterTargetMl: 2000,
      dailyStepTarget: 6000,
      weightKg: 70,
      heightCm: 175,
    });
  };
  return { calls, services: { nutrition, activity, sleep, profile } };
}

test("Nutrition context reads exact calories, macros, water, targets, and meal history without leaking unfinished meals", async () => {
  const { calls, services } = createMockSources();

  // Calories + target check ("Tôi còn thiếu bao nhiêu calo?")
  const calorieCheck = await buildHealthContext(contextInput("Hôm nay tôi còn thiếu bao nhiêu calo?"), services);
  assert.deepEqual(calls.map((entry) => entry[0]).sort(), ["nutrition", "profile"]);
  assert.ok(calls.every((entry) => entry[1] === userA));
  assert.deepEqual(calorieCheck?.dates, ["2026-11-30"]);
  assert.deepEqual(calorieCheck?.nutrition?.dailyTargets, { calories: 2100, waterMl: 2000 });
  assert.deepEqual(calorieCheck?.nutrition?.days, [{
    status: "available",
    localDate: "2026-11-30",
    caloriesConsumed: 412.5,
    proteinG: 46.5,
    carbsG: 42,
    fatG: 5.4,
  }]);
  assert.equal(calorieCheck?.activity?.status, "not_requested");
  assert.equal(calorieCheck?.sleep?.status, "not_requested");

  // Meal history check ("Bữa sáng tôi ăn gì?") + redaction of email/ObjectId inside custom food names
  const mealHistory = await buildHealthContext(contextInput("Bữa sáng hôm nay tôi ăn gì?"), services);
  const mealJson = JSON.stringify(mealHistory);
  assert.match(mealJson, /Ức gà áp chảo/);
  assert.match(mealJson, /Cơm trắng/);
  assert.doesNotMatch(mealJson, /secret unfinished|user@example\.com|64b000000000000000000099|64b000000000000000000002|weightKg/);

  // Water intake check ("Tôi đã uống bao nhiêu nước?") + empty WaterLog distinction
  const waterCheck = await buildHealthContext(contextInput("Hôm nay tôi đã uống bao nhiêu nước?"), services);
  assert.deepEqual(waterCheck?.nutrition?.days, [{ status: "available", localDate: "2026-11-30", waterIntakeMl: 500 }]);

  services.nutrition = async () => cast({
    meals: [],
    waterLogs: [],
    summary: { caloriesConsumed: 0, proteinG: 0, carbsG: 0, fatG: 0, waterConsumedMl: 0 },
  });
  const emptyWater = await buildHealthContext(contextInput("Hôm nay tôi đã uống đủ nước chưa?"), services);
  assert.equal(emptyWater?.nutrition?.status, "empty");
  assert.equal(emptyWater?.nutrition?.code, "NO_HEALTH_DATA");
  assert.deepEqual(emptyWater?.nutrition?.dailyTargets, { calories: 2100, waterMl: 2000 });
  assert.deepEqual(emptyWater?.nutrition?.days, [{ status: "empty", localDate: "2026-11-30" }]);
});

test("Activity context reads DailyStepLog without double-counting workout steps and respects missing step logs", async () => {
  const { calls, services } = createMockSources();

  const workoutHistory = await buildHealthContext(contextInput("Hôm nay tôi đã tập những bài nào và đi đủ bước chưa?"), services);
  assert.deepEqual(calls.map((entry) => entry[0]).sort(), ["activity", "profile"]);
  assert.equal(workoutHistory?.activity?.dailyStepTarget, 6000);
  assert.deepEqual(workoutHistory?.activity?.days, [{
    status: "available",
    localDate: "2026-11-30",
    steps: 2000, // From DailyStepLog only, never 2000 + 600
    caloriesBurned: 150,
    durationMinutes: 45,
    distanceKm: 3.5,
    activities: [{ title: "Đi bộ công viên", durationMinutes: 45, caloriesBurned: 150 }],
  }]);
  assert.equal(workoutHistory?.nutrition?.status, "not_requested");
  assert.equal(workoutHistory?.sleep?.status, "not_requested");
  assert.doesNotMatch(JSON.stringify(workoutHistory), /private workout note|64b000000000000000000021/);

  // When no DailyStepLog exists, do not fabricate steps: 0 even if ActivityRecord has steps
  services.activity = async () => cast({
    records: [{ title: "Chạy máy", durationMinutes: 20, caloriesBurned: 180, steps: 2200 }],
    stepLog: null,
    summary: { steps: 0, totalDurationMinutes: 20, caloriesBurned: 180, totalDistanceKm: 0, activityCount: 1 },
  });
  const withoutStepLog = await buildHealthContext(contextInput("Hôm nay tôi vận động bao lâu?"), services);
  assert.deepEqual(withoutStepLog?.activity?.days, [{
    status: "available",
    localDate: "2026-11-30",
    caloriesBurned: 180,
    durationMinutes: 20,
  }]);

  // Empty day must report status: "empty" and code: "NO_HEALTH_DATA" without claiming 0 workouts as confirmed inactivity
  services.activity = async () => cast({
    records: [],
    stepLog: null,
    summary: { steps: 0, totalDurationMinutes: 0, caloriesBurned: 0, totalDistanceKm: 0, activityCount: 0 },
  });
  const emptyActivity = await buildHealthContext(contextInput("Hôm nay tôi đã đốt bao nhiêu calo?"), services);
  assert.equal(emptyActivity?.activity?.status, "empty");
  assert.equal(emptyActivity?.activity?.code, "NO_HEALTH_DATA");
});

test("Sleep context assigns overnight sessions to wake-up date in IANA timezone without inventing stages or quality", async () => {
  const { calls, services } = createMockSources();

  // Verify exact rule: 23:15 29/11 to 06:45 30/11 in Asia/Ho_Chi_Minh = 450 minutes on 2026-11-30
  const derivedHoChiMinh = deriveSleepFields(
    new Date("2026-11-29T16:15:00Z"),
    new Date("2026-11-29T23:45:00Z"),
    "Asia/Ho_Chi_Minh",
  );
  assert.deepEqual(derivedHoChiMinh, { durationMinutes: 450, localDate: "2026-11-30" });
  const derivedUtc = deriveSleepFields(
    new Date("2026-11-29T16:15:00Z"),
    new Date("2026-11-29T23:45:00Z"),
    "UTC",
  );
  assert.deepEqual(derivedUtc, { durationMinutes: 450, localDate: "2026-11-29" });

  // Overnight sleep without recorded quality must NOT invent sleepQuality or sleep stages
  const lastNight = await buildHealthContext(contextInput("Đêm qua tôi ngủ bao nhiêu tiếng?"), services);
  assert.deepEqual(lastNight?.sleep?.days, [{
    status: "available",
    wakeUpDate: "2026-11-30",
    totalSleepMinutes: 450,
    sessionCount: 1,
  }]);
  assert.doesNotMatch(JSON.stringify(lastNight), /deepSleep|remSleep|lightSleep|sleepStages|sleepQuality|private sleep note/);

  // Empty day vs recorded self-reported quality + multiple sessions on wake-up date
  const yesterdaySleep = await buildHealthContext(contextInput("Hôm qua tôi ngủ bao lâu?"), services);
  assert.equal(yesterdaySleep?.sleep?.status, "empty");
  assert.equal(yesterdaySleep?.sleep?.code, "NO_HEALTH_DATA");
  assert.deepEqual(calls, [
    ["sleep", userA, "2026-11-30"],
    ["sleep", userA, "2026-11-29"],
  ]);

  services.sleep = async (_owner, date) => cast({
    localDate: date,
    records: [
      { durationMinutes: 420, localDate: date, quality: "good", note: "hidden" },
      { durationMinutes: 30, localDate: date },
    ],
    summary: { recordsCount: 2, totalSleepMinutes: 450, totalSleepHours: 7.5 },
  });
  const withQuality = await buildHealthContext(contextInput("Hôm nay tôi ngủ thế nào?"), services);
  assert.deepEqual(withQuality?.sleep?.days, [{
    status: "available",
    wakeUpDate: "2026-11-30",
    totalSleepMinutes: 450,
    sessionCount: 2,
    sessions: [
      { durationMinutes: 420, sleepQuality: "good", source: "self_reported" },
      { durationMinutes: 30 },
    ],
  }]);
});

test("Intent detection separates single domains, overview, general knowledge, and multi-turn follow-ups", async () => {
  const { calls, services } = createMockSources();

  // Single-domain examples from specification
  for (const q of [
    "Hôm nay tôi ăn bao nhiêu calo?",
    "Tôi đã nạp đủ protein chưa?",
    "Tôi đã uống bao nhiêu nước?",
    "Bữa sáng tôi ăn gì?",
    "Tôi còn thiếu bao nhiêu calo?",
  ]) {
    assert.deepEqual(identifyHealthIntent(q)?.domains, ["nutrition"], `Expected nutrition for: ${q}`);
  }

  for (const q of [
    "Hôm nay tôi đi được bao nhiêu bước?",
    "Tôi đã đốt bao nhiêu calo?",
    "Tôi vận động bao lâu?",
    "Tôi đã tập những bài nào?",
  ]) {
    assert.deepEqual(identifyHealthIntent(q)?.domains, ["activity"], `Expected activity for: ${q}`);
  }

  for (const q of [
    "Đêm qua tôi ngủ bao nhiêu tiếng?",
    "Hôm qua tôi ngủ thế nào?",
    "Tôi đã ghi nhận bao nhiêu phiên ngủ?",
  ]) {
    assert.deepEqual(identifyHealthIntent(q)?.domains, ["sleep"], `Expected sleep for: ${q}`);
  }

  // Overview examples must select all three domains
  for (const q of [
    "Tình trạng sức khỏe hôm nay của tôi thế nào?",
    "Đánh giá tổng thể dinh dưỡng, vận động và giấc ngủ của tôi.",
    "Tổng quan sức khỏe của tôi hôm nay",
  ]) {
    assert.deepEqual(identifyHealthIntent(q)?.domains, ["nutrition", "activity", "sleep"], `Expected all domains for: ${q}`);
  }

  // General knowledge & generic advice questions must NOT query personal health services
  for (const q of [
    "Protein là gì?",
    "Đi bộ có lợi ích gì?",
    "Tại sao cần ngủ đủ giấc?",
    "Tôi nên ăn gì tối nay?",
    "100g ức gà có bao nhiêu calo?",
  ]) {
    assert.equal(identifyHealthIntent(q), null, `Expected null intent for: ${q}`);
    assert.equal(await buildHealthContext(contextInput(q), services), undefined);
  }
  assert.equal(calls.length, 0);

  // Follow-up questions understand recent conversation history (accented & unaccented)
  assert.deepEqual(identifyHealthIntent("Con hom qua?", ["Hôm nay tôi đi bao nhiêu bước?"])?.domains, ["activity"]);
  const followUpProtein = identifyHealthIntent("Còn protein thì sao?", ["Hôm qua tôi ăn bao nhiêu calo?"]);
  assert.deepEqual(followUpProtein?.domains, ["nutrition"]);
  assert.match(followUpProtein?.text ?? "", /hom qua/);
  const followUpTarget = identifyHealthIntent("Đã đạt mục tiêu chưa?", ["Hôm nay tôi đi được bao nhiêu bước?"]);
  assert.deepEqual(followUpTarget?.domains, ["activity"]);
  assert.equal(followUpTarget?.targets, true);
});

test("Dates, timezones, and partial domain service errors return explicit error codes without zeroing metrics", async () => {
  const { calls, services } = createMockSources();

  for (const timeZone of [undefined, "Invalid/Zone", "+07:00"]) {
    const res = await buildHealthContext({ ...contextInput("Tôi ngủ bao lâu hôm nay?"), timeZone }, services);
    assert.equal(res?.code, "INVALID_TIMEZONE");
    assert.match(res?.clarification ?? "", /múi giờ/);
  }
  for (const question of [
    "Tôi ngủ bao lâu ngày 2026-02-30?",
    "Tôi ngủ bao lâu ngày 10/11?",
    "Tôi ăn bao nhiêu calo từ 28/11/2026 đến 29/11/2026?",
  ]) {
    const res = await buildHealthContext(contextInput(question), services);
    assert.equal(res?.code, "INVALID_DATE");
    assert.ok(res?.clarification);
  }
  assert.equal(calls.length, 0);

  // Profile timezone takes priority over request metadata timezone when present
  const profileZoneRes = await buildHealthContext({
    ...contextInput("Hôm nay tôi ăn bao nhiêu calo?"),
    timeZone: "UTC",
    profileTimeZone: "Asia/Ho_Chi_Minh",
  }, services);
  assert.equal(profileZoneRes?.timeZone, "Asia/Ho_Chi_Minh");
  assert.deepEqual(profileZoneRes?.dates, ["2026-11-30"]);

  // Partial domain failures isolate NUTRITION_SERVICE_ERROR / ACTIVITY_SERVICE_ERROR / SLEEP_SERVICE_ERROR
  services.activity = async () => { throw new Error("secret mongo stack trace"); };
  const sevenDays = await buildHealthContext(contextInput("Tổng quan sức khỏe của tôi 7 ngày gần đây"), services);
  assert.equal(sevenDays?.dates?.length, 7);
  assert.equal(sevenDays?.dates?.[0], "2026-11-24");
  assert.equal(sevenDays?.dates?.[6], "2026-11-30");
  assert.equal(sevenDays?.activity?.status, "error");
  assert.equal(sevenDays?.activity?.code, "ACTIVITY_SERVICE_ERROR");
  assert.equal(sevenDays?.nutrition?.status, "available");
  assert.equal(sevenDays?.sleep?.status, "available");
  assert.doesNotMatch(JSON.stringify(sevenDays), /secret mongo stack trace/);

  services.nutrition = async () => { throw new Error("nutrition failure"); };
  services.sleep = async () => { throw new Error("sleep failure"); };
  const otherFailures = await buildHealthContext(contextInput("Tình trạng sức khỏe ngày 29/11/2026 của tôi thế nào?"), services);
  assert.deepEqual(otherFailures?.dates, ["2026-11-29"]);
  assert.equal(otherFailures?.nutrition?.code, "NUTRITION_SERVICE_ERROR");
  assert.equal(otherFailures?.sleep?.code, "SLEEP_SERVICE_ERROR");
});

function setupChatPipeline(t: TestContext, options: {
  ollamaFetch?: typeof fetch;
  useMockProvider?: boolean;
  timeoutMs?: number;
} = {}) {
  const conversations: Row[] = [];
  const messages: Row[] = [];
  const consents = new Map<string, Row>();
  let nextId = 0;
  let tail = Promise.resolve();

  const compare = (a: unknown, b: unknown): number =>
    a instanceof Date && b instanceof Date ? +a - +b : String(a).localeCompare(String(b));
  const match = (row: Row, filter: Row): boolean => Object.entries(filter).every(([key, wanted]) => {
    if (key === "$or") return (wanted as Row[]).some((part) => match(row, part));
    const value = row[key];
    if (wanted && typeof wanted === "object" && !(wanted instanceof Date)) {
      if ("$exists" in wanted) return (value !== undefined) === wanted.$exists;
      if ("$ne" in wanted) return compare(value, wanted.$ne) !== 0;
      if ("$lt" in wanted) return compare(value, wanted.$lt) < 0;
      if ("$gt" in wanted) return compare(value, wanted.$gt) > 0;
    }
    return compare(value, wanted) === 0;
  });
  const makeQuery = <T>(read: () => T) => {
    let sortOrder: Record<string, number> = {};
    let maxRows = Infinity;
    return {
      session() { return this; },
      lean() { return this; },
      sort(order: Record<string, number>) { sortOrder = order; return this; },
      limit(size: number) { maxRows = size; return this; },
      async exec() {
        const result = read();
        if (!Array.isArray(result)) return result ? structuredClone(result) : result;
        return structuredClone(result.sort((a: Row, b: Row) => {
          for (const [key, dir] of Object.entries(sortOrder)) {
            const diff = compare(a[key], b[key]);
            if (diff) return diff * dir;
          }
          return 0;
        }).slice(0, maxRows));
      },
    };
  };

  t.mock.method(UserModel, "exists", async (filter: { _id: string }) => [userA, userB].includes(filter._id));
  t.mock.method(ChatConversation.db, "transaction", (action: (session: object) => Promise<unknown>) => {
    const run = tail.then(async () => {
      const [oldConv, oldMsg] = structuredClone([conversations, messages]);
      const oldConsents = structuredClone(consents);
      try {
        return await action({});
      } catch (err) {
        conversations.splice(0, conversations.length, ...oldConv);
        messages.splice(0, messages.length, ...oldMsg);
        consents.clear();
        for (const [k, v] of oldConsents) consents.set(k, v);
        throw err;
      }
    });
    tail = run.then(() => {}, () => {});
    return run;
  });

  for (const [model, rows] of [[ChatConversation, conversations], [ChatMessage, messages]] as const) {
    t.mock.method(model, "init", async () => model);
    const insert = (fields: Row) => {
      const dupField = fields.role === "assistant" ? "replyToMessageId" : "clientRequestId";
      const unique = { userId: fields.userId, conversationId: fields.conversationId, [dupField]: fields[dupField] };
      if (rows.some((row) => match(row, unique))) throw Object.assign(new Error("duplicate"), { code: 11000 });
      const row = {
        ...fields,
        _id: (++nextId).toString(16).padStart(24, "0"),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      rows.push(row);
      return structuredClone(row);
    };
    t.mock.method(model, "create", async (fields: Row | Row[]) =>
      Array.isArray(fields) ? fields.map(insert) : insert(fields));
    t.mock.method(model, "find", (filter: Row) => makeQuery(() => rows.filter((row) => match(row, filter))));
    t.mock.method(model, "findOne", (filter: Row) => makeQuery(() => rows.find((row) => match(row, filter)) ?? null));
    t.mock.method(model, "exists", (filter: Row) => ({
      session: async () => rows.find((row) => match(row, filter)) ?? null,
    }));
    const applyUpdate = (filter: Row, patch: { $inc?: Record<string, number>; $set?: Row; $unset?: Row; $max?: Row }) => {
      const row = rows.find((item) => match(item, filter));
      if (!row) return null;
      Object.assign(row, patch.$set);
      for (const key of Object.keys(patch.$unset ?? {})) delete row[key];
      for (const [key, step] of Object.entries(patch.$inc ?? {})) row[key] = Number(row[key] ?? 0) + step;
      for (const [key, val] of Object.entries(patch.$max ?? {})) if (compare(val, row[key]) > 0) row[key] = val;
      return row;
    };
    t.mock.method(model, "findOneAndUpdate", (filter: Row, patch: Parameters<typeof applyUpdate>[1]) =>
      makeQuery(() => applyUpdate(filter, patch)));
    t.mock.method(model, "updateOne", async (filter: Row, patch: Parameters<typeof applyUpdate>[1]) =>
      applyUpdate(filter, patch));
    t.mock.method(model, "deleteMany", async (filter: Row) => {
      for (let i = rows.length - 1; i >= 0; i--) if (match(rows[i], filter)) rows.splice(i, 1);
    });
  }

  t.mock.method(ChatConsent, "init", async () => ChatConsent);
  t.mock.method(ChatConsent, "findOne", (filter: { userId: string }) =>
    makeQuery(() => consents.get(filter.userId) ?? null));
  t.mock.method(ChatConsent, "findOneAndUpdate", (
    filter: Row,
    patch: { $set?: Row; $inc?: Record<string, number> },
    opts?: { upsert?: boolean },
  ) => makeQuery(() => {
    const current = consents.get(String(filter.userId));
    if (current) {
      if (!match(current, filter)) return null;
      Object.assign(current, patch.$set);
      for (const [k, step] of Object.entries(patch.$inc ?? {})) current[k] = Number(current[k] ?? 0) + step;
      return current;
    }
    if (!opts?.upsert) return null;
    const created: Row = { userId: filter.userId, ...patch.$set };
    consents.set(String(filter.userId), created);
    return created;
  }));

  const mockHealth = createMockSources();
  t.mock.method(healthContextSources, "nutrition", mockHealth.services.nutrition);
  t.mock.method(healthContextSources, "activity", mockHealth.services.activity);
  t.mock.method(healthContextSources, "sleep", mockHealth.services.sleep);
  t.mock.method(healthContextSources, "profile", mockHealth.services.profile);

  const secret = "health-context-jwt-secret";
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const ollamaBodies: Record<string, unknown>[] = [];
  const defaultOllamaFetch: typeof fetch = async (_url, init) => {
    ollamaBodies.push(JSON.parse(String(init?.body)));
    return Response.json({
      message: { content: "Câu trả lời tiếng Việt từ Qwen.", thinking: "hidden chain of thought" },
    });
  };
  const aiConfig = readChatAiConfig({ CHAT_AI_PROVIDER: "ollama" });
  if (aiConfig.provider !== "ollama") throw new Error("Expected ollama config");
  const provider = options.useMockProvider
    ? new MockAIProvider()
    : new OllamaProvider(aiConfig, options.ollamaFetch ?? defaultOllamaFetch);

  const controller = chatController(new ChatService(
    provider,
    options.timeoutMs ?? 5_000,
    aiConfig.contextMaxMessages,
    aiConfig.maxOutputTokens,
    true, // requireConsent enabled
  ));

  const signToken = (owner: string, expiresInSeconds = 60) =>
    jwt.sign({ sub: owner }, secret, { expiresIn: expiresInSeconds });

  const dispatch = async (
    action: (req: Request, res: ExpressResponse) => Promise<void>,
    reqInit: {
      token?: string | null;
      query?: Record<string, unknown>;
      params?: Record<string, string>;
      body?: Record<string, unknown>;
      idempotencyKey?: string;
    } = {},
  ) => {
    let status = 200;
    let payload: Record<string, unknown> = {};
    const headers: Record<string, string | undefined> = {
      authorization: reqInit.token === null
        ? undefined
        : `Bearer ${reqInit.token ?? signToken(userA)}`,
      "idempotency-key": reqInit.idempotencyKey,
    };
    const req = {
      query: reqInit.query ?? {},
      params: reqInit.params ?? {},
      body: reqInit.body,
      header: (name: string) => headers[name.toLowerCase()],
    } as unknown as Request;
    const res = {
      status(code: number) { status = code; return this; },
      json(data: Record<string, unknown>) { payload = data; return this; },
    } as unknown as ExpressResponse;

    let passedAuth = false;
    await authenticate(req, res, () => { passedAuth = true; });
    if (passedAuth) await action(req, res);
    return { status, body: payload };
  };

  return {
    controller,
    dispatch,
    signToken,
    messages,
    conversations,
    consents,
    healthCalls: mockHealth.calls,
    ollamaBodies,
  };
}

test("Two-layer consent, revocation, owner isolation, and non-persistence/non-logging of Health Context", async (t) => {
  const logged = ["log", "info", "warn", "error"].map((method) =>
    t.mock.method(console, method as "log", () => {}));
  const env = setupChatPipeline(t);
  const { controller, dispatch, messages, healthCalls, ollamaBodies } = env;

  // 1. Missing or invalid JWT rejected on Consent and Chat endpoints
  assert.equal((await dispatch(controller.getConsent, { token: null })).status, 401);
  assert.equal((await dispatch(controller.getConsent, { token: "invalid-token" })).status, 401);

  // 2. Default consent is false for both flags; PUT /consent rejects userId and policyVersion tampering
  assert.ok(ChatConsent.schema.indexes().some(([fields, opts]) => fields.userId === 1 && opts.unique));
  const defaultConsent = await dispatch(controller.getConsent);
  assert.equal(defaultConsent.status, 200);
  assert.deepEqual((defaultConsent.body.data as { consent: unknown }).consent, {
    aiProcessingConsent: false,
    healthDataConsent: false,
    policyVersion: "chat-local-v1",
    revision: null,
  });
  assert.equal((await dispatch(controller.updateConsent, {
    body: { aiProcessingConsent: true, userId: userB },
  })).status, 400);
  assert.equal((await dispatch(controller.updateConsent, {
    body: { aiProcessingConsent: true, policyVersion: "custom" },
  })).status, 400);

  // 3. Create conversation; sending message without AI consent fails with 403 AI_CONSENT_REQUIRED and never calls Ollama
  const createdConv = await dispatch(controller.create, { body: { clientRequestId: "conv-1" } });
  assert.equal(createdConv.status, 201);
  const conversationId = (createdConv.body.data as { conversation: { id: string } }).conversation.id;

  const noConsentSend = await dispatch(controller.send, {
    params: { conversationId },
    body: { clientRequestId: "msg-no-ai", content: "Protein là gì?" },
  });
  assert.equal(noConsentSend.status, 403);
  assert.equal(noConsentSend.body.code, "AI_CONSENT_REQUIRED");
  assert.equal(ollamaBodies.length, 0);
  assert.equal(healthCalls.length, 0);

  // 4. Grant ONLY aiProcessingConsent (healthDataConsent remains false)
  const aiOnly = await dispatch(controller.updateConsent, { body: { aiProcessingConsent: true } });
  assert.equal(aiOnly.status, 200);
  assert.equal((aiOnly.body.data as { consent: { healthDataConsent: boolean } }).consent.healthDataConsent, false);
  // User B's consent remains untouched
  assert.equal((await getChatConsent(userB)).aiProcessingConsent, false);

  // General knowledge question works when aiProcessingConsent=true & healthDataConsent=false
  const generalReply = await dispatch(controller.send, {
    params: { conversationId },
    body: {
      clientRequestId: "msg-general",
      content: "Protein là gì?",
      context: { timeZone: "Asia/Ho_Chi_Minh" },
    },
  });
  assert.equal(generalReply.status, 201);
  assert.equal(healthCalls.length, 0);
  assert.equal(ollamaBodies.length, 1);

  // Personal health question with healthDataConsent=false does NOT query Nutrition/Activity/Sleep
  const personalDenied = await dispatch(controller.send, {
    params: { conversationId },
    body: {
      clientRequestId: "msg-health-denied",
      content: "Hôm nay tôi ăn bao nhiêu calo?",
      context: { timeZone: "Asia/Ho_Chi_Minh" },
    },
  });
  assert.equal(personalDenied.status, 201);
  assert.equal(healthCalls.length, 0);
  assert.match(JSON.stringify(ollamaBodies.at(-1)), /consent_denied/);
  assert.doesNotMatch(JSON.stringify(ollamaBodies.at(-1)), /412\.5|2000/);

  // Explicit domains request with healthDataConsent=false returns 403 HEALTH_DATA_CONSENT_REQUIRED
  const explicitDenied = await dispatch(controller.send, {
    params: { conversationId },
    body: {
      clientRequestId: "msg-explicit-denied",
      content: "Hôm nay tôi ăn bao nhiêu calo?",
      context: { timeZone: "Asia/Ho_Chi_Minh", domains: ["nutrition"] },
    },
  });
  assert.equal(explicitDenied.status, 403);
  assert.equal(explicitDenied.body.code, "HEALTH_DATA_CONSENT_REQUIRED");

  // 5. Reject body containing userId, arbitrary healthSnapshot, invalid timeZone, or invalid localDate
  assert.equal((await dispatch(controller.send, {
    params: { conversationId },
    body: { clientRequestId: "bad-owner", content: "Xin chào", userId: userB },
  })).status, 400);
  assert.equal((await dispatch(controller.send, {
    params: { conversationId },
    body: { clientRequestId: "bad-snap", content: "Xin chào", healthSnapshot: { calories: 9999 } },
  })).status, 400);
  const badTz = await dispatch(controller.send, {
    params: { conversationId },
    body: { clientRequestId: "bad-tz", content: "Xin chào", context: { timeZone: "Mars/Olympus" } },
  });
  assert.equal(badTz.status, 400);
  assert.equal(badTz.body.code, "INVALID_TIMEZONE");
  const badDate = await dispatch(controller.send, {
    params: { conversationId },
    body: {
      clientRequestId: "bad-date",
      content: "Xin chào",
      context: { timeZone: "Asia/Ho_Chi_Minh", localDate: "2026-02-30" },
    },
  });
  assert.equal(badDate.status, 400);
  assert.equal(badDate.body.code, "INVALID_DATE");

  // 6. Grant healthDataConsent=true -> queries ONLY User A's Nutrition, strips PII/IDs/thinking, never saves HealthContext in DB
  await dispatch(controller.updateConsent, { body: { healthDataConsent: true } });
  const personalAllowed = await dispatch(controller.send, {
    params: { conversationId },
    body: {
      clientRequestId: "msg-health-ok",
      content: "Hôm nay tôi đã nạp bao nhiêu protein?",
      context: { timeZone: "Asia/Ho_Chi_Minh" },
    },
  });
  assert.equal(personalAllowed.status, 201);
  assert.ok(healthCalls.length > 0);
  assert.ok(healthCalls.every((entry) => entry[1] === userA));

  const ollamaPayloadStr = JSON.stringify(ollamaBodies.at(-1));
  assert.match(ollamaPayloadStr, /412\.5/);
  assert.doesNotMatch(ollamaPayloadStr, new RegExp(`${userA}|${userB}|64b000000000000000000011|Bearer|health-context-jwt-secret`));
  assert.doesNotMatch(JSON.stringify(personalAllowed.body), /hidden chain of thought|thinking/);

  // Verify MongoDB ChatMessage documents do NOT store HealthContext snapshot or thinking
  for (const storedMsg of messages) {
    const rawMsg = JSON.stringify(storedMsg);
    assert.doesNotMatch(rawMsg, /412\.5|caloriesConsumed|Dữ liệu tham khảo|hidden chain of thought/);
  }

  // 7. Revoking healthDataConsent takes effect immediately on next turn and omits prior usedHealthData turns
  await dispatch(controller.updateConsent, { body: { healthDataConsent: false } });
  const callsBeforeAfterRevoke = healthCalls.length;
  const afterHealthRevoke = await dispatch(controller.send, {
    params: { conversationId },
    body: {
      clientRequestId: "msg-after-revoke",
      content: "Đi bộ có lợi ích gì?",
      context: { timeZone: "Asia/Ho_Chi_Minh" },
    },
  });
  assert.equal(afterHealthRevoke.status, 201);
  assert.equal(healthCalls.length, callsBeforeAfterRevoke);
  assert.doesNotMatch(JSON.stringify(ollamaBodies.at(-1)), /Hôm nay tôi đã nạp bao nhiêu protein\?|412\.5/);

  // 8. Revoking aiProcessingConsent blocks subsequent turns completely
  await dispatch(controller.updateConsent, { body: { aiProcessingConsent: false } });
  const ollamaCountBeforeAiRevoke = ollamaBodies.length;
  const afterAiRevoke = await dispatch(controller.send, {
    params: { conversationId },
    body: { clientRequestId: "msg-after-ai-revoke", content: "Protein là gì?" },
  });
  assert.equal(afterAiRevoke.status, 403);
  assert.equal(afterAiRevoke.body.code, "AI_CONSENT_REQUIRED");
  assert.equal(ollamaBodies.length, ollamaCountBeforeAiRevoke);

  // Zero health context or prompt logs emitted to console
  assert.ok(logged.every((fn) => fn.mock.callCount() === 0));
});

test("Mid-flight consent revocation prevents saving Ollama reply, and MockAIProvider remains independently testable", async (t) => {
  let notifyStarted!: () => void;
  let releaseOllama!: (res: Response) => void;
  const ollamaStarted = new Promise<void>((resolve) => { notifyStarted = resolve; });
  const ollamaResponse = new Promise<Response>((resolve) => { releaseOllama = resolve; });

  const env = setupChatPipeline(t, {
    ollamaFetch: async () => {
      notifyStarted();
      return ollamaResponse;
    },
  });
  const { controller, dispatch, messages } = env;

  await dispatch(controller.updateConsent, { body: { aiProcessingConsent: true, healthDataConsent: true } });
  const convRes = await dispatch(controller.create, { body: { clientRequestId: "conv-race" } });
  const conversationId = (convRes.body.data as { conversation: { id: string } }).conversation.id;

  const inflight = dispatch(controller.send, {
    params: { conversationId },
    body: {
      clientRequestId: "msg-race",
      content: "Hôm nay tôi ăn bao nhiêu calo?",
      context: { timeZone: "Asia/Ho_Chi_Minh" },
    },
  });
  await ollamaStarted;

  // Revoke healthDataConsent while Ollama inference is already running
  await updateChatConsent(userA, { healthDataConsent: false });
  releaseOllama(Response.json({ message: { content: "Phản hồi lẽ ra không được lưu." } }));

  const finished = await inflight;
  assert.equal(finished.status, 403);
  assert.equal(finished.body.code, "HEALTH_DATA_CONSENT_REQUIRED");
  assert.equal(messages.filter((m) => m.role === "assistant").length, 0);
  assert.equal(messages[0]?.status, "retryable_failed");

  // Verify MockAIProvider works with consent system enabled too
  const mockEnv = setupChatPipeline(t, { useMockProvider: true });
  await mockEnv.dispatch(mockEnv.controller.updateConsent, { body: { aiProcessingConsent: true } });
  const mockConv = await mockEnv.dispatch(mockEnv.controller.create, { body: { clientRequestId: "conv-mock" } });
  const mockConvId = (mockConv.body.data as { conversation: { id: string } }).conversation.id;
  const mockReply = await mockEnv.dispatch(mockEnv.controller.send, {
    params: { conversationId: mockConvId },
    body: { clientRequestId: "msg-mock", content: "Protein là gì?" },
  });
  assert.equal(mockReply.status, 201);
  assert.match(JSON.stringify(mockReply.body), /giả lập/);
});

test("Cross-account queries stay strictly owner-isolated and provider unavailable/timeout return safe error codes", async (t) => {
  let mode: "ok" | "unavailable" | "timeout" = "ok";
  const env = setupChatPipeline(t, {
    timeoutMs: 30,
    ollamaFetch: async (_url, init) => {
      if (mode === "unavailable") throw new TypeError("connect ECONNREFUSED 127.0.0.1:11434");
      if (mode === "timeout") {
        return new Promise((_resolve, reject) => init?.signal?.addEventListener(
          "abort",
          () => reject(init.signal?.reason),
          { once: true },
        ));
      }
      return Response.json({ message: { content: "Phản hồi cho tài khoản B." } });
    },
  });
  const { controller, dispatch, signToken, healthCalls } = env;

  // User A grants consent; User B still has false consent
  await dispatch(controller.updateConsent, {
    token: signToken(userA),
    body: { aiProcessingConsent: true, healthDataConsent: true },
  });
  const convA = await dispatch(controller.create, { token: signToken(userA), body: { clientRequestId: "conv-a" } });
  const convAId = (convA.body.data as { conversation: { id: string } }).conversation.id;

  // User B cannot access User A's conversation (404)
  assert.equal((await dispatch(controller.send, {
    token: signToken(userB),
    params: { conversationId: convAId },
    body: { clientRequestId: "cross-send", content: "Xin chào" },
  })).status, 404);

  // User B grants own consent and queries own activity -> only userB is passed to services
  await dispatch(controller.updateConsent, {
    token: signToken(userB),
    body: { aiProcessingConsent: true, healthDataConsent: true },
  });
  const convB = await dispatch(controller.create, { token: signToken(userB), body: { clientRequestId: "conv-b" } });
  const convBId = (convB.body.data as { conversation: { id: string } }).conversation.id;
  const replyB = await dispatch(controller.send, {
    token: signToken(userB),
    params: { conversationId: convBId },
    body: {
      clientRequestId: "msg-b-1",
      content: "Ngày 30/11/2026 tôi đi được bao nhiêu bước?",
      context: { timeZone: "Asia/Ho_Chi_Minh" },
    },
  });
  assert.equal(replyB.status, 201);
  assert.deepEqual(healthCalls, [["activity", userB, "2026-11-30"]]);

  // Ollama unavailable -> 503 AI_PROVIDER_UNAVAILABLE without leaking socket stack trace
  mode = "unavailable";
  const unavailableRes = await dispatch(controller.send, {
    token: signToken(userB),
    params: { conversationId: convBId },
    body: { clientRequestId: "msg-b-unavail", content: "Protein là gì?" },
  });
  assert.equal(unavailableRes.status, 503);
  assert.equal(unavailableRes.body.code, "AI_PROVIDER_UNAVAILABLE");
  assert.doesNotMatch(JSON.stringify(unavailableRes.body), /ECONNREFUSED|stack/);

  // Ollama timeout -> 504 AI_TIMEOUT without leaking stack trace
  mode = "timeout";
  const timeoutRes = await dispatch(controller.send, {
    token: signToken(userB),
    params: { conversationId: convBId },
    body: { clientRequestId: "msg-b-timeout", content: "Protein là gì?" },
  });
  assert.equal(timeoutRes.status, 504);
  assert.equal(timeoutRes.body.code, "AI_TIMEOUT");
  assert.doesNotMatch(JSON.stringify(timeoutRes.body), /stack/);
});

