import { z } from "zod";
import { CHAT_TITLE_LIMIT } from "../models/ChatConversation.js";
import { CHAT_INPUT_LIMIT } from "../models/ChatMessage.js";
import { isIanaTimeZone } from "../models/activityDateFields.js";

export const chatId = z.string().regex(/^[0-9a-f]{24}$/i).transform((value) => value.toLowerCase());
export const requestKey = z.string().trim().min(1).max(128).regex(/^[\w.:-]+$/);
export const listQuery = z.strictObject({
  limit: z.string().regex(/^\d{1,2}$/).transform(Number).pipe(z.int().min(1).max(50)).optional(),
  cursor: z.string().min(1).max(512).regex(/^[\w-]+$/).optional(),
});
export const emptyQuery = z.strictObject({});
export const emptyBody = z.strictObject({}).optional();
export const conversationParams = z.strictObject({ conversationId: chatId });
export const conversationBody = z.strictObject({
  clientRequestId: requestKey, title: z.string().trim().min(1).max(CHAT_TITLE_LIMIT).optional(),
});
export const messageBody = z.strictObject({
  clientRequestId: requestKey,
  content: z.string().trim().min(1).max(CHAT_INPUT_LIMIT),
  consentRevision: z.string().trim().min(1).max(128).optional(),
  context: z.strictObject({
    localDate: z.iso.date().optional(),
    timeZone: z.string().max(100).refine(isIanaTimeZone),
    domains: z.array(z.enum(["nutrition", "activity", "sleep"])).min(1).max(3).optional(),
  }).optional(),
});
export type ConversationInput = z.output<typeof conversationBody>;
export type MessageInput = z.output<typeof messageBody>;
export type ChatPageQuery = z.output<typeof listQuery>;
export const consentBody = z.strictObject({
  aiProcessingConsent: z.boolean().optional(),
  healthDataConsent: z.boolean().optional(),
}).refine((value) => Object.values(value).some((flag) => flag !== undefined));
