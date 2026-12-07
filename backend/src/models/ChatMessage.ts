import { model, Schema } from "mongoose";

export const CHAT_INPUT_LIMIT = 300;
export const CHAT_OUTPUT_LIMIT = 4000;
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  conversationId: { type: Schema.Types.ObjectId, ref: "ChatConversation", required: true, immutable: true },
  role: { type: String, enum: ["user", "assistant"] as const, required: true, immutable: true },
  content: { type: String, required: true, trim: true, maxlength: CHAT_OUTPUT_LIMIT, immutable: true },
  clientRequestId: { type: String, maxlength: 128, immutable: true,
    required: function (this: { role: string }): boolean { return this.role === "user"; } },
  requestHash: { type: String, immutable: true,
    required: function (this: { role: string }): boolean { return this.role === "user"; } },
  replyToMessageId: { type: Schema.Types.ObjectId, ref: "ChatMessage", immutable: true,
    required: function (this: { role: string }): boolean { return this.role === "assistant"; } },
  status: { type: String, enum: ["pending", "processing", "completed", "retryable_failed", "failed"] as const, required: true },
  leaseUntil: Date,
  attemptId: String,
  usedHealthData: Boolean,
}, { timestamps: { createdAt: true, updatedAt: false }, strict: "throw" });

schema.index({ userId: 1, conversationId: 1, createdAt: -1, _id: -1 });
schema.index({ userId: 1, conversationId: 1, clientRequestId: 1 }, {
  unique: true, partialFilterExpression: { role: "user", clientRequestId: { $type: "string" } },
});
schema.index({ userId: 1, conversationId: 1, replyToMessageId: 1 }, {
  unique: true, partialFilterExpression: { role: "assistant", replyToMessageId: { $type: "objectId" } },
});
schema.index({ userId: 1, conversationId: 1, status: 1, leaseUntil: 1 });
export default model("ChatMessage", schema);
