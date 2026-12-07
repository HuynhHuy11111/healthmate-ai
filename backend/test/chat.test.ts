import assert from "node:assert/strict";
import { once } from "node:events";
import { test, type TestContext } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import ChatConversation from "../src/models/ChatConversation.js";
import ChatMessage from "../src/models/ChatMessage.js";
import UserModel from "../src/models/User.js";
import { createChatRouter } from "../src/routes/chat.routes.js";
import type { IAIProvider } from "../src/services/aiProvider.js";
import { AIProviderUnavailableError } from "../src/services/aiProvider.js";
import { MockAIProvider } from "../src/services/mockAiProvider.js";

type Row = Record<string, unknown>;
const A = "64a000000000000000000001";
const B = "64a000000000000000000002";
const duplicate = () => Object.assign(new Error("duplicate"), { code: 11000 });
const compare = (a: unknown, b: unknown): number =>
  a instanceof Date && b instanceof Date ? +a - +b : String(a).localeCompare(String(b));
const match = (row: Row, filter: Row): boolean => Object.entries(filter).every(([key, wanted]) => {
  if (key === "$or") return (wanted as Row[]).some((part) => match(row, part));
  const value = row[key];
  if (wanted && typeof wanted === "object" && !(wanted instanceof Date)) {
    if ("$exists" in wanted) return (value !== undefined) === wanted.$exists;
    if ("$lt" in wanted) return compare(value, wanted.$lt) < 0;
    if ("$gt" in wanted) return compare(value, wanted.$gt) > 0;
  }
  return compare(value, wanted) === 0;
});
function query<T>(read: () => T) {
  let sort: Record<string, number> = {};
  let limit = Infinity;
  return {
    session() { return this; }, lean() { return this; },
    sort(order: Record<string, number>) { sort = order; return this; },
    limit(size: number) { limit = size; return this; },
    async exec() {
      const result = read();
      if (!Array.isArray(result)) return result ? structuredClone(result) : result;
      return structuredClone(result.sort((a: Row, b: Row) => {
        for (const [key, direction] of Object.entries(sort)) {
          const order = compare(a[key], b[key]);
          if (order) return order * direction;
        }
        return 0;
      }).slice(0, limit));
    },
  };
}
function mockStorage(t: TestContext) {
  const conversations: Row[] = [];
  const messages: Row[] = [];
  let nextId = 0;
  let tail = Promise.resolve();
  t.mock.method(UserModel, "exists", async () => true);
  t.mock.method(ChatConversation.db, "transaction", (action: (session: object) => Promise<unknown>) => {
    const result = tail.then(async () => {
      const [oldConversations, oldMessages] = structuredClone([conversations, messages]);
      try { return await action({}); }
      catch (error) {
        conversations.splice(0, conversations.length, ...oldConversations);
        messages.splice(0, messages.length, ...oldMessages);
        throw error;
      }
    });
    tail = result.then(() => {}, () => {});
    return result;
  });
  for (const [model, rows] of [[ChatConversation, conversations], [ChatMessage, messages]] as const) {
    t.mock.method(model, "init", async () => model);
    const insert = (fields: Row) => {
      const duplicateField = fields.role === "assistant" ? "replyToMessageId" : "clientRequestId";
      const unique = { userId: fields.userId, conversationId: fields.conversationId, [duplicateField]: fields[duplicateField] };
      if (rows.some((row) => match(row, unique))) throw duplicate();
      const row = { ...fields, _id: (++nextId).toString(16).padStart(24, "0"),
        createdAt: new Date(), updatedAt: new Date() };
      rows.push(row);
      return structuredClone(row);
    };
    t.mock.method(model, "create", async (fields: Row | Row[]) => Array.isArray(fields) ? fields.map(insert) : insert(fields));
    t.mock.method(model, "find", (filter: Row) => query(() => rows.filter((row) => match(row, filter))));
    t.mock.method(model, "findOne", (filter: Row) => query(() => rows.find((row) => match(row, filter)) ?? null));
    t.mock.method(model, "exists", (filter: Row) => {
      const read = () => rows.find((row) => match(row, filter)) ?? null;
      return { session: async () => read() };
    });
    const update = (filter: Row, patch: { $inc?: Record<string, number>; $set?: Row; $unset?: Row; $max?: Row }) => {
      const row = rows.find((item) => match(item, filter));
      if (!row) return null;
      Object.assign(row, patch.$set);
      for (const key of Object.keys(patch.$unset ?? {})) delete row[key];
      for (const [key, step] of Object.entries(patch.$inc ?? {})) row[key] = Number(row[key] ?? 0) + step;
      for (const [key, value] of Object.entries(patch.$max ?? {})) if (compare(value, row[key]) > 0) row[key] = value;
      return row;
    };
    t.mock.method(model, "findOneAndUpdate", (filter: Row, patch: Parameters<typeof update>[1]) =>
      query(() => update(filter, patch)));
    t.mock.method(model, "updateOne", async (filter: Row, patch: Parameters<typeof update>[1]) => update(filter, patch));
    t.mock.method(model, "deleteMany", async (filter: Row) => {
      for (let i = rows.length - 1; i >= 0; i--) if (match(rows[i], filter)) rows.splice(i, 1);
    });
  }
  return { conversations, messages };
}

type HttpData = {
  conversation: { id: string };
  conversations: { id: string }[];
  messages: { id: string; role: string; status: string }[];
  nextCursor: string | null;
  userMessage: { id: string };
  assistantMessage: { content: string; replyToMessageId: string } | null;
};

async function http(t: TestContext, provider: IAIProvider, timeout?: number, contextMaxMessages?: number) {
  const db = mockStorage(t);
  const secret = "chat-loopback-test-only";
  const prior = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  t.after(() => {
    if (prior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prior;
  });
  const app = express();
  app.use("/api/chat", createChatRouter(provider, timeout, contextMaxMessages));
  const server = app.listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const token = (owner: string, seconds = 60) => jwt.sign({ sub: owner }, secret, { expiresIn: seconds });
  const call = async (path: string, options: {
    method?: string; body?: object; auth?: string | null; key?: string;
  } = {}) => {
    const auth = options.auth === undefined ? token(A) : options.auth;
    const response = await fetch(`http://127.0.0.1:${address.port}/api/chat/conversations${path}`, {
      method: options.method ?? (options.body ? "POST" : "GET"),
      headers: { ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
        ...(options.key ? { "Idempotency-Key": options.key } : {}),
        ...(options.body ? { "Content-Type": "application/json" } : {}) },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const body = await response.json() as { success: boolean; code?: string; data: HttpData };
    return { status: response.status, ...body };
  };
  const create = async (clientRequestId = "conversation") => {
    const response = await call("", { body: { clientRequestId } });
    assert.equal(response.status, 201);
    return response.data.conversation.id;
  };
  return { ...db, call, token, create };
}

test("Chat schemas declare owner/date and partial idempotency indexes", async () => {
  assert.ok(ChatConversation.schema.indexes().some(([fields, options]) =>
    fields.userId === 1 && fields.clientRequestId === 1 && options.unique));
  assert.ok(ChatConversation.schema.indexes().some(([fields]) => fields.lastMessageAt === -1));
  assert.ok(ChatMessage.schema.indexes().some(([fields]) => fields.conversationId === 1 && fields.createdAt === -1));
  assert.equal(ChatMessage.schema.indexes().filter(([, options]) => options.unique && options.partialFilterExpression).length, 2);
  await assert.rejects(new ChatMessage({ userId: A, conversationId: B,
    role: "assistant", content: "reply", status: "completed" }).validate());
  await assert.rejects(new ChatMessage({ userId: A, conversationId: B,
    role: "user", content: "hello", status: "pending" }).validate());
});

test("Chat HTTP validates auth and input, scopes cursors and supports delete replay", async (t) => {
  const { call, token, create, messages } = await http(t, new MockAIProvider());
  for (const auth of [null, "invalid", token(A, -1)]) assert.equal((await call("", { auth })).status, 401);
  assert.equal((await call("", { body: { clientRequestId: "key", userId: B } })).status, 400);
  assert.equal((await call("", { body: { clientRequestId: "key", title: "x".repeat(17_000) } })).status, 413);
  const first = await create();
  const second = await create("second");
  assert.equal((await call("", { body: { clientRequestId: "conversation" } })).status, 200);
  assert.equal((await call("", { body: { clientRequestId: "conversation", title: "different" } })).status, 409);
  const page = await call("?limit=1");
  assert.equal(page.data.conversations[0].id, second);
  assert.ok(page.data.nextCursor);
  const older = await call(`?limit=1&cursor=${page.data.nextCursor}`);
  assert.equal(older.data.conversations[0].id, first);
  assert.equal((await call(`?cursor=${page.data.nextCursor}`, { auth: token(B) })).status, 400);
  assert.deepEqual((await call("", { auth: token(B) })).data.conversations, []);
  assert.equal((await call("/bad/messages")).status, 400);
  const messagePath = `/${first}/messages`;
  assert.equal((await call(messagePath, { auth: token(B) })).status, 404);
  assert.equal((await call(messagePath, { auth: token(B), body: { content: "hi", clientRequestId: "turn" } })).status, 404);
  assert.equal((await call(messagePath, { body: { content: "x".repeat(301), clientRequestId: "turn" } })).status, 400);
  assert.equal((await call(messagePath, { body: { content: "hi", clientRequestId: "turn",
    context: { timeZone: "Asia/Bangkok", domains: ["sleep"] } } })).status, 403);
  assert.equal(messages.length, 0);
  assert.equal((await call(messagePath, { body: { content: "hi", clientRequestId: "turn" } })).status, 201);
  assert.equal(messages.length, 2);
  assert.equal((await call(`/${first}`, { method: "DELETE", key: "delete", auth: token(B) })).status, 404);
  assert.equal((await call(`/${first}`, { method: "DELETE" })).status, 400);
  assert.equal((await call(`/${first}`, { method: "DELETE", key: "delete" })).status, 200);
  assert.equal((await call(`/${first}`, { method: "DELETE", key: "delete" })).status, 200);
  assert.equal((await call(`/${first}`, { method: "DELETE", key: "changed" })).status, 404);
  assert.equal((await call(messagePath)).status, 404);
  assert.equal(messages.length, 0);
});

test("Chat HTTP coalesces concurrent retries and keeps one linked response", async (t) => {
  let called = 0;
  let started!: () => void;
  let finish!: (response: { content: string }) => void;
  const entered = new Promise<void>((resolve) => { started = resolve; });
  const response = new Promise<{ content: string }>((resolve) => { finish = resolve; });
  const { call, create, messages } = await http(t, { generate: () => { called++; started(); return response; } });
  const id = await create();
  const path = `/${id}/messages`;
  const body = { content: "Xin chào", clientRequestId: "same" };
  const pending = call(path, { body });
  await entered;
  const duplicateRequest = await call(path, { body });
  assert.equal(duplicateRequest.status, 202);
  assert.equal(duplicateRequest.data.assistantMessage, null);
  assert.equal((await call(path, { body: { ...body, content: "changed" } })).status, 409);
  finish({ content: "Mock response" });
  const created = await pending;
  assert.equal(created.status, 201);
  assert.equal(created.data.assistantMessage?.replyToMessageId, created.data.userMessage.id);
  const replay = await call(path, { body });
  assert.equal(replay.status, 200);
  assert.deepEqual(replay.data, created.data);
  assert.equal(called, 1);
  assert.equal(messages.length, 2);
  const first = await call(path + "?limit=1");
  assert.equal(first.data.messages[0].role, "assistant");
  const second = await call(path + `?limit=1&cursor=${first.data.nextCursor}`);
  assert.equal(second.data.messages[0].role, "user");
});

test("Chat groups provider faults and allows retry without duplicating the user message", async (t) => {
  let calls = 0;
  const { call, create, messages } = await http(t, { async generate() {
    if (++calls === 1) throw new Error("private details");
    if (calls === 2) return new Promise(() => {});
    return { content: "Mock after retry" };
  } }, 25);
  const id = await create();
  const path = `/${id}/messages`;
  const body = { content: "Xin chào", clientRequestId: "retry" };
  assert.equal((await call(path, { body })).code, "AI_UPSTREAM_ERROR");
  assert.equal(messages[0].status, "retryable_failed");
  assert.equal((await call(path, { body })).code, "AI_TIMEOUT");
  assert.equal(messages.length, 1);
  assert.equal((await call(path, { body })).status, 201);
  assert.equal(messages.length, 2);
});

test("Deleting a conversation while the provider runs prevents a late reply from being saved", async (t) => {
  let started!: () => void;
  let finish!: (result: { content: string }) => void;
  const entered = new Promise<void>((resolve) => { started = resolve; });
  const response = new Promise<{ content: string }>((resolve) => { finish = resolve; });
  const { call, create, messages } = await http(t, { generate() { started(); return response; } });
  const id = await create();
  const pending = call(`/${id}/messages`, { body: { content: "Test", clientRequestId: "late" } });
  await entered;
  const deletion = await call(`/${id}`, { method: "DELETE", key: "delete-during-reply" });
  assert.equal(deletion.status, 200);
  finish({ content: "Late mock response" });
  assert.equal((await pending).status, 404);
  assert.equal(messages.length, 0);
});

test("Chat forwards only the configured recent history and reports unavailable provider without a fallback reply", async (t) => {
  const calls: Parameters<IAIProvider["generate"]>[0][] = [];
  const { call, create, messages } = await http(t, {
    async generate(input) {
      calls.push(input);
      if (calls.length === 3) throw new AIProviderUnavailableError();
      return { content: "Mock answer" };
    },
  }, undefined, 2);
  const path = `/${await create()}/messages`;
  for (const content of ["first", "second", "third"]) {
    const result = await call(path, { body: { clientRequestId: content, content } });
    assert.equal(result.status, content === "third" ? 503 : 201);
    if (content === "third") assert.equal(result.code, "AI_PROVIDER_UNAVAILABLE");
  }
  assert.deepEqual(calls[2].messages.map((entry) => entry.content), ["second", "Mock answer", "third"]);
  assert.equal(messages.filter((entry) => entry.role === "assistant").length, 2);
  assert.equal(messages.at(-1)?.status, "retryable_failed");
});
