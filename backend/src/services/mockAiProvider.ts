import type { IAIProvider } from "./aiProvider.js";

export class MockAIProvider implements IAIProvider {
  async generate(_input: Parameters<IAIProvider["generate"]>[0], { signal }: { signal: AbortSignal }) {
    signal.throwIfAborted();
    return { content: "Phản hồi giả lập của HealthMate AI. Lượt gửi đã được xử lý trong chế độ kiểm thử." };
  }
}
