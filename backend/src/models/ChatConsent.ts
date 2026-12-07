import { model, Schema } from "mongoose";

const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  aiProcessingConsent: { type: Boolean, required: true, default: false },
  healthDataConsent: { type: Boolean, required: true, default: false },
  policyVersion: { type: String, required: true },
  revision: { type: String, required: true },
  writeRevision: { type: Number, select: false },
}, { timestamps: true, strict: "throw" });
schema.index({ userId: 1 }, { unique: true });
export default model("ChatConsent", schema);
