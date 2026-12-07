import { model, Schema, type InferSchemaType } from "mongoose";
import { activityDateFields, isIanaTimeZone } from "./activityDateFields.js";

export const SLEEP_QUALITIES = ["good", "fair", "poor"] as const;

export const deriveSleepFields = (startedAt: Date, endedAt: Date, timeZone: string) => {
  const elapsed = endedAt.getTime() - startedAt.getTime();
  if (!Number.isFinite(elapsed) || elapsed <= 0 || !isIanaTimeZone(timeZone)) return null;
  const parts = new Intl.DateTimeFormat("en", {
    timeZone, calendar: "iso8601", numberingSystem: "latn", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(endedAt);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)!.value;
  return {
    durationMinutes: elapsed / 60_000,
    localDate: `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`,
  };
};

const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  ...activityDateFields,
  startedAt: { type: Date, required: true },
  endedAt: { type: Date, required: true },
  durationMinutes: { type: Number, required: true, min: 0, validate: Number.isFinite },
  quality: { type: String, enum: SLEEP_QUALITIES },
  note: { type: String, trim: true, maxlength: 1000 },
  clientRequestId: { type: String, required: true, trim: true, minlength: 1, maxlength: 128, immutable: true },
  createRequestHash: { type: String, required: true, immutable: true },
}, { timestamps: true, strict: "throw" });

schema.pre("validate", function () {
  if (!this.startedAt || !this.endedAt || !this.timeZone) return;
  const fields = deriveSleepFields(this.startedAt, this.endedAt, this.timeZone);
  if (!fields) {
    this.invalidate("endedAt", "Sleep timestamps or timezone are invalid");
    return;
  }
  this.set(fields);
});
schema.index({ userId: 1, localDate: 1, endedAt: -1 });
schema.index({ userId: 1, clientRequestId: 1 }, { unique: true });

export type SleepRecord = InferSchemaType<typeof schema>;
export default model<SleepRecord>("SleepRecord", schema);
