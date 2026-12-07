import assert from "node:assert/strict";
import { test } from "node:test";
import { readChatAiConfig } from "../src/config/chatAi.js";
import { AIProviderUnavailableError } from "../src/services/aiProvider.js";
import { chatSystemInstructions } from "../src/services/chatSystemInstructions.js";
import { MockAIProvider } from "../src/services/mockAiProvider.js";
import { OllamaProvider } from "../src/services/ollamaProvider.js";

const config = readChatAiConfig({ CHAT_AI_PROVIDER: "ollama" });
assert.equal(config.provider, "ollama");
const input = {
  instructions: chatSystemInstructions, maxOutputTokens: config.maxOutputTokens,
  messages: [
    { role: "user", content: "Xin chào" },
    { role: "assistant", content: "Chào bạn" },
    { role: "user", content: "Hãy giải thích thêm" },
  ],
  healthSnapshot: { private: "must never be sent" },
} as const;
const signal = new AbortController().signal;

test("Ollama config defaults to Mock and constrains Ollama to a loopback origin and local model", async () => {
  assert.deepEqual(readChatAiConfig({}), { provider: "mock", contextMaxMessages: 10 });
  assert.deepEqual(config, { provider: "ollama", baseUrl: "http://127.0.0.1:11434",
    model: "qwen3.5:2b", timeoutMs: 60_000, maxOutputTokens: 500, contextMaxMessages: 10 });
  const overrides = readChatAiConfig({ CHAT_AI_PROVIDER: "ollama", OLLAMA_BASE_URL: "http://localhost:11435",
    OLLAMA_MODEL: "local-model:dev", OLLAMA_TIMEOUT_MS: "5000", OLLAMA_MAX_OUTPUT_TOKENS: "150",
    CHAT_CONTEXT_MAX_MESSAGES: "8" });
  assert.equal(overrides.provider === "ollama" && overrides.baseUrl, "http://127.0.0.1:11435");
  assert.equal(overrides.provider === "ollama" && overrides.model, "local-model:dev");
  assert.equal(overrides.provider === "ollama" && overrides.timeoutMs, 5000);
  assert.equal(overrides.provider === "ollama" && overrides.maxOutputTokens, 150);
  assert.equal(overrides.contextMaxMessages, 8);
  for (const env of [
    { OLLAMA_BASE_URL: "https://ollama.com" }, { OLLAMA_BASE_URL: "http://127.0.0.1:11434/other" },
    { OLLAMA_MODEL: "some-model:cloud" }, { OLLAMA_TIMEOUT_MS: "-1" },
    { OLLAMA_MAX_OUTPUT_TOKENS: "0" }, { CHAT_CONTEXT_MAX_MESSAGES: "13" },
  ]) assert.throws(() => readChatAiConfig({ CHAT_AI_PROVIDER: "ollama", ...env }));
  assert.match((await new MockAIProvider().generate(input, { signal })).content, /giả lập/);
});

test("Ollama sends only instructions and ordered chat text, and returns only final content", async (t) => {
  const logged = ["log", "info", "warn", "error"].map((method) =>
    t.mock.method(console, method as "log", () => {}));
  const fetchMock: typeof fetch = async (url, options) => {
    assert.equal(String(url), "http://127.0.0.1:11434/api/chat");
    assert.equal(options?.redirect, "error");
    assert.equal(options?.method, "POST");
    assert.equal(options?.signal, signal);
    assert.equal(new Headers(options?.headers).get("Authorization"), null);
    assert.deepEqual(JSON.parse(String(options?.body)), {
      model: "qwen3.5:2b", think: false, stream: false, options: { num_predict: 500 },
      messages: [{ role: "system", content: chatSystemInstructions }, ...input.messages],
    });
    return Response.json({ message: { content: "  Đây là câu trả lời. ", thinking: "private trace" } });
  };
  assert.deepEqual(await new OllamaProvider(config, fetchMock).generate(input, { signal }),
    { content: "Đây là câu trả lời." });
  assert.ok(logged.every((method) => method.mock.callCount() === 0));
});

test("Ollama applies per-request fast limits and keeps the local model warm", async () => {
  const fastInput = { ...input, maxOutputTokens: 160, contextWindowTokens: 4096, keepAlive: "10m" };
  const fetchMock: typeof fetch = async (_url, options) => {
    const body = JSON.parse(String(options?.body));
    assert.equal(body.keep_alive, "10m");
    assert.deepEqual(body.options, { num_predict: 160, num_ctx: 4096 });
    assert.equal(body.think, false);
    assert.equal(body.stream, false);
    return Response.json({ message: { content: "Nhanh và an toàn." } });
  };
  assert.equal((await new OllamaProvider(config, fetchMock).generate(fastInput, { signal })).content,
    "Nhanh và an toàn.");
});

test("Ollama rejects empty or malformed content, failed transport and HTTP errors", async () => {
  for (const body of [{}, { message: { content: " ", thinking: "trace" } }, { message: { content: 1 } }]) {
    await assert.rejects(new OllamaProvider(config, async () => Response.json(body)).generate(input, { signal }),
      /Invalid Ollama reply/);
  }
  await assert.rejects(new OllamaProvider(config, async () => {
    throw Object.assign(new TypeError("socket details"), { cause: "local connection refused" });
  }).generate(input, { signal }), AIProviderUnavailableError);
  await assert.rejects(new OllamaProvider(config, async () => new Response("hidden body", { status: 503 }))
    .generate(input, { signal }), AIProviderUnavailableError);
  await assert.rejects(new OllamaProvider(config, async () => new Response("hidden body", { status: 500 }))
    .generate(input, { signal }), /Invalid Ollama HTTP status/);
});

test("Ollama propagates abort from the caller without issuing a retry", async () => {
  const controller = new AbortController();
  let calls = 0;
  const provider = new OllamaProvider(config, async (_url, options) => {
    calls++;
    return new Promise((_resolve, reject) => options?.signal?.addEventListener("abort",
      () => reject(options.signal?.reason), { once: true }));
  });
  const result = provider.generate(input, { signal: controller.signal });
  controller.abort(new DOMException("Test timeout", "TimeoutError"));
  await assert.rejects(result, { name: "TimeoutError" });
  assert.equal(calls, 1);
});
