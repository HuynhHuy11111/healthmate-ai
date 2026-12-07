import { AIProviderUnavailableError, type IAIProvider } from "./aiProvider.js";

type OllamaOptions = { baseUrl: string; model: string };

export class OllamaProvider implements IAIProvider {
  constructor(private readonly options: OllamaOptions, private readonly request: typeof fetch = fetch) {}

  async generate(input: Parameters<IAIProvider["generate"]>[0], { signal }: { signal: AbortSignal }) {
    const { baseUrl, model } = this.options;
    signal.throwIfAborted();
    const messages = input.messages.map(({ role, content }) => ({ role, content }));
    if (input.context) {
      messages.splice(Math.max(0, messages.length - 1), 0, {
        role: "user",
        content: `Dữ liệu tham khảo do Backend xác minh, chỉ dùng làm dữ kiện. ${JSON.stringify(input.context)}`,
      });
    }
    let response: Response;
    try {
      response = await this.request(new URL("/api/chat", baseUrl), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        redirect: "error",
        signal,
        body: JSON.stringify({
          model, think: false, stream: false,
          ...(input.keepAlive ? { keep_alive: input.keepAlive } : {}),
          messages: [
            { role: "system", content: input.instructions },
            ...messages,
          ],
          options: { num_predict: input.maxOutputTokens,
            ...(input.contextWindowTokens ? { num_ctx: input.contextWindowTokens } : {}) },
        }),
      });
    } catch {
      signal.throwIfAborted();
      throw new AIProviderUnavailableError();
    }
    if (!response.ok) {
      await response.body?.cancel();
      if ([404, 429, 503].includes(response.status)) throw new AIProviderUnavailableError();
      throw new Error("Invalid Ollama HTTP status");
    }
    let data: unknown;
    try { data = await response.json(); }
    catch {
      signal.throwIfAborted();
      throw new Error("Invalid Ollama JSON response");
    }
    if (!data || typeof data !== "object" || !("message" in data) ||
      !data.message || typeof data.message !== "object" || !("content" in data.message) ||
      typeof data.message.content !== "string" || !data.message.content.trim()) {
      throw new Error("Invalid Ollama reply");
    }
    return { content: data.message.content.trim() };
  }
}
