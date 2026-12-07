import express, { Router, type ErrorRequestHandler } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { chatController, chatFailure } from "../controllers/chat.controller.js";
import { ChatService } from "../services/chat.service.js";
import type { IAIProvider } from "../services/aiProvider.js";
import { MockAIProvider } from "../services/mockAiProvider.js";

export function createChatRouter(provider: IAIProvider, timeoutMs?: number, contextMaxMessages?: number,
  maxOutputTokens?: number, requireConsent = false) {
  const router = Router();
  const chat = chatController(new ChatService(provider, timeoutMs, contextMaxMessages, maxOutputTokens, requireConsent));
  router.use(authenticate);
  router.use(express.json({ limit: "16kb" }));
  router.get("/consent", chat.getConsent);
  router.put("/consent", chat.updateConsent);
  router.get("/conversations", chat.list);
  router.post("/conversations", chat.create);
  router.get("/conversations/:conversationId/messages", chat.messages);
  router.post("/conversations/:conversationId/messages", chat.send);
  router.delete("/conversations/:conversationId", chat.remove);
  router.use((_req, res) => { chatFailure(res, 404, "CHAT_ROUTE_NOT_FOUND", "Chat route not found"); });
  const parseError: ErrorRequestHandler = (error, _req, res, _next) => {
    const status = error?.status;
    if (status === 413) chatFailure(res, 413, "PAYLOAD_TOO_LARGE", "Chat request exceeded the size limit");
    else if (status === 400 || status === 415) chatFailure(res, 400, "VALIDATION_ERROR", "Invalid chat request");
    else chatFailure(res, 500, "CHAT_INTERNAL_ERROR", "Unable to process chat request");
  };
  router.use(parseError);
  return router;
}
export default createChatRouter(new MockAIProvider());
