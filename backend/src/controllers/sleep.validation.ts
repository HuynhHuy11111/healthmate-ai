import { z } from "zod";
import { isIanaTimeZone } from "../models/activityDateFields.js";
import { SLEEP_QUALITIES } from "../models/SleepRecord.js";

const timestamp = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const fields = z.strictObject({
  startedAt: timestamp,
  endedAt: timestamp,
  timeZone: z.string().refine(isIanaTimeZone, "Invalid IANA timezone"),
  quality: z.enum(SLEEP_QUALITIES).optional(),
  note: z.string().trim().max(1000).optional(),
});
export const createSleepSchema = fields.extend({ clientRequestId: z.string().trim().min(1).max(128) })
  .refine(({ startedAt, endedAt }) => endedAt > startedAt, { path: ["endedAt"], message: "End must follow start" });
export const patchSleepSchema = fields.partial().extend({ quality: fields.shape.quality.nullable(), note: fields.shape.note.nullable() })
  .refine((input) => Object.values(input).some((value) => value !== undefined), "At least one sleep field is required");
export type CreateSleepInput = z.output<typeof createSleepSchema>;
export type PatchSleepInput = z.output<typeof patchSleepSchema>;
