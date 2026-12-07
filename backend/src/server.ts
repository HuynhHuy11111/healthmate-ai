import { createApp } from "./app.js";
import { connectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { readChatAiConfig } from "./config/chatAi.js";
import { createChatRouter } from "./routes/chat.routes.js";
import { MockAIProvider } from "./services/mockAiProvider.js";
import { OllamaProvider } from "./services/ollamaProvider.js";

const HOST = "0.0.0.0";

const startServer = async (): Promise<void> => {
  try {
    const config = readChatAiConfig(process.env);
    const requireConsent = config.provider === "ollama" || process.env.NODE_ENV === "production";
    const router = config.provider === "ollama"
      ? createChatRouter(new OllamaProvider(config), config.timeoutMs, config.contextMaxMessages, config.maxOutputTokens, true)
      : createChatRouter(new MockAIProvider(), undefined, config.contextMaxMessages, undefined, requireConsent);
    const app = createApp(router);
    await connectDatabase(env.mongodbUri);

    app.listen(env.port, HOST, () => {
      console.log(`HealthMate API listening on http://${HOST}:${env.port}`);
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown startup error";
    console.error(`Server startup failed: ${message}`);
    process.exitCode = 1;
  }
};

void startServer();
