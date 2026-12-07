import { createHash, randomUUID } from "node:crypto";
import type { ClientSession, InferSchemaType, Types } from "mongoose";
import type { ChatPageQuery, ConversationInput, MessageInput } from "../controllers/chat.validation.js";
import Conversation from "../models/ChatConversation.js";
import Message, { CHAT_OUTPUT_LIMIT } from "../models/ChatMessage.js";
import { AIProviderUnavailableError, type IAIProvider } from "./aiProvider.js";
import { chatSystemInstructions } from "./chatSystemInstructions.js";
import { getChatConsent, lockChatConsent } from "./chatConsent.service.js";
import { buildHealthContext, type SanitizedHealthContext } from "./healthContext.service.js";
import { classifyChatResponse, deterministicChatReply, fastChatSystemInstructions,
  type ChatResponseMode } from "./chatResponseMode.js";

export class ChatError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}
const missing = () => new ChatError(404, "CONVERSATION_NOT_FOUND", "Conversation not found");
const conflict = () => new ChatError(409, "IDEMPOTENCY_CONFLICT", "Request ID is already in use");
const busy = () => new ChatError(409, "CONVERSATION_BUSY", "Another message is being processed");
const invalidCursor = () => new ChatError(400, "VALIDATION_ERROR", "Invalid cursor");
const aiConsentRequired = () => new ChatError(403, "AI_CONSENT_REQUIRED", "Current AI processing consent is required");
const healthConsentRequired = () => new ChatError(403, "HEALTH_DATA_CONSENT_REQUIRED", "Health data consent is required");
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const duplicate = (error: unknown) => !!error && typeof error === "object" && "code" in error && error.code === 11000;
const live = { deletedAt: { $exists: false } };

type ConversationRow = NonNullable<Awaited<ReturnType<typeof readConversation>>>;
type MessageRow = InferSchemaType<typeof Message.schema> & { _id: Types.ObjectId };
const readConversation = (filter: { _id?: string; userId: string; clientRequestId?: string }) =>
  Conversation.findOne(filter).lean().exec();
const conversationDto = (row: ConversationRow) => ({
  id: row._id.toString(), title: row.title, lastMessageAt: row.lastMessageAt,
  createdAt: row.createdAt, updatedAt: row.updatedAt,
});
const messageDto = (row: MessageRow) => ({
  id: row._id.toString(), role: row.role, content: row.content,
  clientRequestId: row.clientRequestId, replyToMessageId: row.replyToMessageId?.toString(),
  status: row.status, createdAt: row.createdAt,
});

const readCursor = (cursor: string | undefined, scope: string, dateField: "lastMessageAt" | "createdAt") => {
  if (!cursor) return {};
  try {
    const decoded: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (!Array.isArray(decoded) || decoded.length !== 3) throw invalidCursor();
    const [cursorScope, date, id] = decoded;
    if (cursorScope !== scope || typeof date !== "string" || typeof id !== "string" ||
      !/^[a-f0-9]{24}$/.test(id) || new Date(date).toISOString() !== date) throw invalidCursor();
    return { $or: [{ [dateField]: { $lt: new Date(date) } }, { [dateField]: new Date(date), _id: { $lt: id } }] };
  } catch { throw invalidCursor(); }
};
const nextCursor = (scope: string, date: Date, id: string) =>
  Buffer.from(JSON.stringify([scope, date.toISOString(), id])).toString("base64url");

export class ChatService {
  constructor(private readonly provider: IAIProvider, private readonly timeoutMs = 10_000,
    private readonly contextMaxMessages = 10, private readonly maxOutputTokens = 350,
    private readonly requireConsent = false) {}

  private async indexes() {
    await Promise.all([Conversation.init(), Message.init()]);
  }

  // All mutating transactions for one conversation write this document first.
  // This serializes short state transitions, not the provider call.
  private async lock(owner: { userId: string; _id: string }, session: ClientSession) {
    const row = await Conversation.findOneAndUpdate(owner, { $inc: { writeRevision: 1 } },
      { session, new: true, timestamps: false }).lean().exec();
    if (!row) throw missing();
    return row;
  }

  async listConversations(userId: string, query: ChatPageQuery) {
    const limit = query.limit ?? 20;
    const scope = hash(["conversations", userId]);
    const rows = await Conversation.find({ userId, ...live, ...readCursor(query.cursor, scope, "lastMessageAt") })
      .sort({ lastMessageAt: -1, _id: -1 }).limit(limit + 1).lean().exec();
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return { conversations: page.map(conversationDto),
      nextCursor: rows.length > limit && last ? nextCursor(scope, last.lastMessageAt, last._id.toString()) : null };
  }

  async createConversation(userId: string, input: ConversationInput) {
    await Conversation.init();
    const { clientRequestId } = input;
    const title = input.title ?? "Hội thoại mới";
    const createRequestHash = hash([input.title ?? null]);
    try {
      const row = await Conversation.create({ userId, title, clientRequestId, createRequestHash, lastMessageAt: new Date() });
      return { status: 201, data: { conversation: conversationDto(row) } };
    } catch (error) {
      if (!duplicate(error)) throw error;
      const row = await readConversation({ userId, clientRequestId });
      if (!row || row.deletedAt) throw missing();
      if (row.createRequestHash !== createRequestHash) throw conflict();
      return { status: 200, data: { conversation: conversationDto(row) } };
    }
  }

  async listMessages(userId: string, conversationId: string, query: ChatPageQuery) {
    const row = await readConversation({ userId, _id: conversationId });
    if (!row || row.deletedAt) throw missing();
    const limit = query.limit ?? 20;
    const scope = hash(["messages", userId, conversationId]);
    const rows = await Message.find({ userId, conversationId, ...readCursor(query.cursor, scope, "createdAt") })
      .sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean().exec();
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return { messages: page.map(messageDto),
      nextCursor: rows.length > limit && last ? nextCursor(scope, last.createdAt, last._id.toString()) : null };
  }

  async sendMessage(userId: string, conversationId: string, input: MessageInput) {
    await this.indexes();
    const owner = { userId, _id: conversationId };
    const scope = { userId, conversationId };
    const requestHash = hash([input.content, input.context ?? null, input.consentRevision ?? null]);
    const attemptId = randomUUID();
    const claim = await Conversation.db.transaction(async (session) => {
      const conversation = await this.lock(owner, session);
      if (conversation.deletedAt) throw missing();
      // The test provider stays isolated from personal health data.
      if (!this.requireConsent && input.context) throw healthConsentRequired();
      const filter = { ...scope, role: "user" as const, clientRequestId: input.clientRequestId };
      const existing = await Message.findOne(filter).session(session).lean().exec();
      if (existing && existing.requestHash !== requestHash) throw conflict();
      if (existing?.status === "completed") {
        const reply = await Message.findOne({ ...scope, role: "assistant", replyToMessageId: existing._id })
          .session(session).lean().exec();
        if (!reply) throw new Error("Incomplete chat state");
        return { kind: "replay", user: existing, reply } as const;
      }
      const now = new Date();
      if (existing?.status === "processing" && existing.leaseUntil && existing.leaseUntil > now) {
        return { kind: "processing", user: existing } as const;
      }
      if (existing?.status === "failed") throw new ChatError(409, "MESSAGE_FAILED", "This message cannot be retried");
      if (await Message.exists({ ...scope, role: "user", status: "processing", leaseUntil: { $gt: now } }).session(session)) throw busy();
      const consent = this.requireConsent ? await getChatConsent(userId) : null;
      if (consent && (!consent.aiProcessingConsent ||
        (input.consentRevision !== undefined && consent.revision !== input.consentRevision))) throw aiConsentRequired();
      if (consent && !consent.healthDataConsent && input.context?.domains?.length) throw healthConsentRequired();
      // Keep the claim active during inference and leave time for the final transaction.
      const leaseMs = Math.max(30_000, this.timeoutMs + 10_000);
      const processing = { status: "processing" as const, attemptId, leaseUntil: new Date(+now + leaseMs) };
      const user = existing
        ? await Message.findOneAndUpdate({ ...scope, _id: existing._id }, { $set: processing },
          { session, new: true }).lean().exec()
        : (await Message.create([{ ...filter, ...processing, content: input.content, requestHash }], { session }))[0];
      if (!user) throw new Error("Unable to claim chat message");
      return { kind: "claimed", user, consent } as const;
    });

    if (claim.kind === "replay") return { status: 200, data: { userMessage: messageDto(claim.user),
      assistantMessage: messageDto(claim.reply), status: "completed" } };
    if (claim.kind === "processing") return { status: 202, data: { userMessage: messageDto(claim.user),
      assistantMessage: null, status: "processing" } };

    const userFilter = { ...scope, _id: claim.user._id, status: "processing" as const, attemptId };
    const failAttempt = () => Message.updateOne(userFilter, {
      $set: { status: "retryable_failed" }, $unset: { attemptId: 1, leaseUntil: 1 },
    });
    let content: string;
    let usedHealthData = false;
    try {
      const consent = claim.consent;
      const verifyConsent = async () => {
        if (!consent) return;
        const current = await getChatConsent(userId);
        if (!current.aiProcessingConsent) throw aiConsentRequired();
        if (consent.healthDataConsent && !current.healthDataConsent) throw healthConsentRequired();
        if (current.revision !== consent.revision) throw aiConsentRequired();
      };
      await verifyConsent();
      const allowHealthHistory = consent ? consent.healthDataConsent : true;
      const history = await Message.find({ ...scope, status: "completed",
        ...(consent && !consent.healthDataConsent ? { usedHealthData: { $ne: true } } : {}),
      })
        .sort({ createdAt: -1, _id: -1 }).limit(this.contextMaxMessages).lean().exec();
      history.reverse();
      const eligibleHistory = history.filter((entry) => allowHealthHistory || !entry.usedHealthData);
      const classifyStarted = performance.now();
      const priorUserMessages = eligibleHistory.filter(({ role }) => role === "user").map((entry) => entry.content);
      const mode = classifyChatResponse(input.content, priorUserMessages);
      const classificationMs = performance.now() - classifyStarted;
      const selectedHistory = mode === "fast" ? eligibleHistory.slice(-4) : eligibleHistory;
      const messages = selectedHistory.map(({ role, content: text }) => ({ role, content: text }));
      await verifyConsent();
      const contextStarted = performance.now();
      const context = consent && mode === "standard" ? await buildHealthContext({
        userId,
        question: input.content,
        priorUserMessages,
        timeZone: input.context?.timeZone,
        permitted: consent.healthDataConsent,
        requestedDomains: input.context?.domains,
      }) : undefined;
      const healthContextMs = performance.now() - contextStarted;
      usedHealthData = !!context?.dates;
      await verifyConsent();
      const leaseRemainingMs = +(claim.user.leaseUntil ?? 0) - Date.now();
      if (leaseRemainingMs <= 0) throw busy();
      messages.push({ role: "user", content: input.content });
      const deterministic = mode === "fast" ? deterministicChatReply(input.content) : null;
      const providerStarted = performance.now();
      content = deterministic ?? await this.generate(messages, Math.min(this.timeoutMs, leaseRemainingMs), context, mode);
      if (process.env.CHAT_PERF_LOG === "1") console.info("[Chat performance]", {
        mode, deterministic: deterministic !== null,
        classificationMs: Math.round(classificationMs), healthContextMs: Math.round(healthContextMs),
        providerMs: Math.round(performance.now() - providerStarted),
        totalInferenceMs: Math.round(performance.now() - classifyStarted),
      });
    } catch (error) {
      await failAttempt();
      throw error;
    }

    return Conversation.db.transaction(async (session) => {
      const conversation = await this.lock(owner, session);
      if (conversation.deletedAt) throw missing();
      if (claim.consent && !await lockChatConsent(userId, claim.consent.revision, session)) {
        const latest = await getChatConsent(userId);
        throw !latest.aiProcessingConsent ? aiConsentRequired()
          : claim.consent.healthDataConsent && !latest.healthDataConsent ? healthConsentRequired()
          : aiConsentRequired();
      }
      const user = await Message.findOneAndUpdate({ ...userFilter, leaseUntil: { $gt: new Date() } }, {
        $set: { status: "completed", ...(usedHealthData ? { usedHealthData } : {}) }, $unset: { attemptId: 1, leaseUntil: 1 },
      }, { session, new: true }).lean().exec();
      if (!user) throw busy();
      const [reply] = await Message.create([{ ...scope, role: "assistant", content,
        status: "completed", replyToMessageId: user._id, ...(usedHealthData ? { usedHealthData } : {}) }], { session });
      await Conversation.updateOne(owner, { $max: { lastMessageAt: reply.createdAt } }, { session });
      return { status: 201, data: { userMessage: messageDto(user), assistantMessage: messageDto(reply), status: "completed" } };
    }).catch(async (error: unknown) => {
      if (error instanceof ChatError && (error.code === "AI_CONSENT_REQUIRED" || error.code === "HEALTH_DATA_CONSENT_REQUIRED")) {
        await failAttempt();
      }
      throw error;
    });
  }

  private async generate(messages: { role: "user" | "assistant"; content: string }[], timeoutMs: number,
    context: SanitizedHealthContext | undefined, mode: ChatResponseMode = "standard") {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new ChatError(504, "AI_TIMEOUT", "Response timed out"));
          controller.abort();
        }, timeoutMs);
      });
      const reply = await Promise.race([timeout, this.provider.generate({
        instructions: mode === "fast" ? fastChatSystemInstructions : chatSystemInstructions,
        messages, maxOutputTokens: mode === "fast" ? Math.min(160, this.maxOutputTokens) : this.maxOutputTokens,
        contextWindowTokens: 4096, keepAlive: "10m",
        ...(context ? { context } : {}),
      }, { signal: controller.signal })]);
      if (typeof reply.content !== "string" || !reply.content.trim() || reply.content.trim().length > CHAT_OUTPUT_LIMIT) {
        throw new Error("Invalid provider response");
      }
      return reply.content.trim();
    } catch (error) {
      if (error instanceof ChatError && error.code === "AI_TIMEOUT") throw error;
      if (error instanceof AIProviderUnavailableError) {
        throw new ChatError(503, "AI_PROVIDER_UNAVAILABLE", "AI service is temporarily unavailable");
      }
      throw new ChatError(502, "AI_UPSTREAM_ERROR", "Unable to generate a reply");
    } finally { clearTimeout(timer); }
  }

  async deleteConversation(userId: string, conversationId: string, key: string) {
    await this.indexes();
    const owner = { userId, _id: conversationId };
    const deleteRequestHash = hash(key);
    return Conversation.db.transaction(async (session) => {
      const row = await this.lock(owner, session);
      if (row.deletedAt) {
        if (row.deleteRequestHash !== deleteRequestHash) throw missing();
        return { id: conversationId };
      }
      await Message.deleteMany({ userId, conversationId }, { session });
      await Conversation.updateOne(owner, { $set: { deletedAt: new Date(), deleteRequestHash,
        title: "Deleted conversation" } }, { session });
      return { id: conversationId };
    });
  }
}
