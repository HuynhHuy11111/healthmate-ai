export function readChatAiConfig(env: Readonly<Record<string, string | undefined>>) {
  const provider = env.CHAT_AI_PROVIDER?.trim() || "mock";
  if (provider !== "mock" && provider !== "ollama") throw new Error("Invalid CHAT_AI_PROVIDER");

  const integer = (name: string, fallback: number, max: number): number => {
    const raw = env[name]?.trim();
    if (!raw) return fallback;
    const value = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < 1 || value > max) {
      throw new Error(`Invalid ${name}`);
    }
    return value;
  };

  const contextMaxMessages = integer("CHAT_CONTEXT_MAX_MESSAGES", 10, 12);
  if (provider === "mock") return { provider, contextMaxMessages } as const;

  let url: URL;
  try { url = new URL(env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434"); }
  catch { throw new Error("Invalid OLLAMA_BASE_URL"); }
  if (url.protocol !== "http:" || !["127.0.0.1", "[::1]", "localhost"].includes(url.hostname) ||
    url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("OLLAMA_BASE_URL must be a local loopback HTTP origin");
  }
  if (url.hostname === "localhost") url.hostname = "127.0.0.1";

  const model = env.OLLAMA_MODEL?.trim() || "qwen3.5:2b";
  if (!/^[a-z0-9][a-z0-9._-]*(?::[a-z0-9][a-z0-9._-]*)?$/i.test(model) ||
    /(?:^|[.:-])cloud(?:$|[.:-])/i.test(model)) throw new Error("OLLAMA_MODEL must identify a local model tag");

  return {
    provider, model, contextMaxMessages, baseUrl: url.origin,
    timeoutMs: integer("OLLAMA_TIMEOUT_MS", 60_000, 300_000),
    maxOutputTokens: integer("OLLAMA_MAX_OUTPUT_TOKENS", 500, 4096),
  } as const;
}
