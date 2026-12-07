import { model, Schema } from "mongoose";

export const CHAT_TITLE_LIMIT = 120;
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  title: { type: String, required: true, trim: true, maxlength: CHAT_TITLE_LIMIT },
  lastMessageAt: { type: Date, required: true },
  clientRequestId: { type: String, required: true, maxlength: 128, immutable: true },
  createRequestHash: { type: String, required: true, immutable: true },
  writeRevision: { type: Number, default: 0, select: false },
  deletedAt: Date,
  deleteRequestHash: String,
}, { timestamps: true, strict: "throw" });

schema.index({ userId: 1, lastMessageAt: -1, _id: -1 });
schema.index({ userId: 1, clientRequestId: 1 }, { unique: true });
export default model("ChatConversation", schema);
