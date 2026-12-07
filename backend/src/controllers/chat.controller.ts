import type { Request, Response } from "express";
import { z } from "zod";
import { ChatError, type ChatService } from "../services/chat.service.js";
import { consentBody, conversationBody, conversationParams, emptyBody, emptyQuery, listQuery, messageBody, requestKey } from "./chat.validation.js";
import { getChatConsent, updateChatConsent } from "../services/chatConsent.service.js";

export const chatFailure = (res: Response, status: number, code: string, message: string) =>
  res.status(status).json({ success: false, message, code });
const success = (res: Response, data: object, status = 200) =>
  res.status(status).json({ success: true, message: "Chat request completed", data });
const isStorageError = (error: unknown) => error instanceof Error && (
  ["MongoNetworkError", "MongoServerSelectionError", "MongooseServerSelectionError", "MongoNotConnectedError"].includes(error.name) ||
  ("code" in error && error.code === 20)
);

const handler = <Schema extends z.ZodType>(
  schema: Schema, run: (owner: string, input: z.output<Schema>, response: Response) => Promise<unknown>,
) => async (req: Request, res: Response): Promise<void> => {
  const owner = req.auth?.userId;
  if (!owner) { chatFailure(res, 401, "UNAUTHORIZED", "Unauthorized"); return; }
  const input = schema.safeParse({
    query: req.query, params: req.params, body: req.body, key: req.header("Idempotency-Key"),
  });
  if (!input.success) {
    const paths = input.error.issues.map((issue) => issue.path.join("."));
    if (paths.includes("body.context.timeZone")) {
      chatFailure(res, 400, "INVALID_TIMEZONE", "Invalid IANA timezone");
      return;
    }
    if (paths.includes("body.context.localDate")) {
      chatFailure(res, 400, "INVALID_DATE", "Invalid calendar date");
      return;
    }
    chatFailure(res, 400, "VALIDATION_ERROR", "Invalid chat request");
    return;
  }
  try { await run(owner, input.data, res); }
  catch (error: unknown) {
    if (error instanceof ChatError) chatFailure(res, error.status, error.code, error.message);
    else if (isStorageError(error)) chatFailure(res, 503, "CHAT_STORAGE_UNAVAILABLE", "Chat storage is unavailable");
    else chatFailure(res, 500, "CHAT_INTERNAL_ERROR", "Unable to process chat request");
  }
};

export const chatController = (chat: ChatService) => ({
  getConsent: handler(z.object({ query: emptyQuery, body: emptyBody }),
    async (owner, _input, res) => success(res, { consent: await getChatConsent(owner) })),
  updateConsent: handler(z.object({ query: emptyQuery, body: consentBody }),
    async (owner, { body }, res) => success(res, { consent: await updateChatConsent(owner, body) })),
  list: handler(z.object({ query: listQuery, body: emptyBody }),
    async (owner, { query }, res) => success(res, await chat.listConversations(owner, query))),
  create: handler(z.object({ query: emptyQuery, body: conversationBody }), async (owner, { body }, res) => {
    const result = await chat.createConversation(owner, body);
    return success(res, result.data, result.status);
  }),
  messages: handler(z.object({ query: listQuery, body: emptyBody, params: conversationParams }),
    async (owner, { params, query }, res) => success(res, await chat.listMessages(owner, params.conversationId, query))),
  send: handler(z.object({ query: emptyQuery, body: messageBody, params: conversationParams }),
    async (owner, { params, body }, res) => {
      const result = await chat.sendMessage(owner, params.conversationId, body);
      return success(res, result.data, result.status);
    }),
  remove: handler(z.object({ query: emptyQuery, body: emptyBody, params: conversationParams, key: requestKey }),
    async (owner, { params, key }, res) => success(res, await chat.deleteConversation(owner, params.conversationId, key))),
});
