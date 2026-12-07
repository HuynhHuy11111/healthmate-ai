import type { SanitizedHealthContext } from "./healthContext.service.js";

export interface IAIProvider {
  generate(input: {
    instructions: string;
    messages: readonly { role: "user" | "assistant"; content: string }[];
    maxOutputTokens: number;
    contextWindowTokens?: number;
    keepAlive?: string;
    context?: SanitizedHealthContext;
  }, options: { signal: AbortSignal }): Promise<{
    content: string;
    usage?: { inputTokens: number; outputTokens: number };
  }>;
}

export class AIProviderUnavailableError extends Error {
  constructor() { super("Local AI service is unavailable"); }
}

