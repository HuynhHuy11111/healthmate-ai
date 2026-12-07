import { randomUUID } from "node:crypto";
import type { ClientSession } from "mongoose";
import Consent from "../models/ChatConsent.js";

export const chatPolicyVersion = "chat-local-v1";
export type ConsentPatch = { aiProcessingConsent?: boolean; healthDataConsent?: boolean };
const toConsent = (row: ConsentPatch & { policyVersion: string; revision: string } | null) => ({
  aiProcessingConsent: row?.policyVersion === chatPolicyVersion && row.aiProcessingConsent === true,
  healthDataConsent: row?.policyVersion === chatPolicyVersion && row.healthDataConsent === true,
  policyVersion: chatPolicyVersion,
  revision: row?.policyVersion === chatPolicyVersion ? row.revision : null,
});
export const getChatConsent = async (userId: string) => toConsent(await Consent.findOne({ userId }).lean().exec());

export async function updateChatConsent(userId: string, patch: ConsentPatch) {
  await Consent.init();
  const revision = randomUUID();
  const fields = { ...patch, revision };
  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await Consent.findOneAndUpdate({ userId, policyVersion: chatPolicyVersion },
      { $set: fields }, { new: true, runValidators: true }).lean().exec();
    if (existing) return toConsent(existing);
    try {
      const row = await Consent.findOneAndUpdate({ userId, policyVersion: { $ne: chatPolicyVersion } },
        { $set: { aiProcessingConsent: false, healthDataConsent: false, ...fields, policyVersion: chatPolicyVersion } },
        { new: true, upsert: true, runValidators: true }).lean().exec();
      if (row) return toConsent(row);
    } catch (error) {
      if (!error || typeof error !== "object" || !("code" in error) || error.code !== 11000) throw error;
    }
  }
  throw new Error("Could not update chat consent");
}

// Gate the final transaction against concurrent consent updates without changing its public revision.
export async function lockChatConsent(userId: string, revision: string | null, session: ClientSession) {
  if (!revision) return false;
  const row = await Consent.findOneAndUpdate({ userId, revision, policyVersion: chatPolicyVersion, aiProcessingConsent: true },
    { $inc: { writeRevision: 1 } }, { session, new: true, timestamps: false }).lean().exec();
  return !!row;
}
