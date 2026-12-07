import { z } from "zod";
import { ACTIVITY_CALORIE_SOURCES, WORKOUT_CATEGORIES } from "../models/ActivityRecord.js";
import { STEP_SOURCES } from "../models/DailyStepLog.js";
import { isIanaTimeZone } from "../models/activityDateFields.js";

const nonEmpty = z.string().trim().min(1);
const timeZone = nonEmpty.refine(isIanaTimeZone, "Invalid IANA timezone");
const timestamp = z.iso.datetime({ offset: true })
  .refine((value) => Number.isFinite(Date.parse(value)), "Invalid timestamp")
  .transform((value) => new Date(value));

export const activityLocalDate = (date: Date, zone: string): string => {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: zone, calendar: "iso8601", numberingSystem: "latn",
    year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const part = (name: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === name)?.value ?? "";
  return `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`;
};

const recordFields = z.strictObject({
  title: nonEmpty,
  category: z.enum(WORKOUT_CATEGORIES),
  startedAt: timestamp,
  timeZone,
  durationMinutes: z.int().positive(),
  caloriesBurned: z.number().nonnegative(),
  calorieSource: z.enum(ACTIVITY_CALORIE_SOURCES),
  distanceKm: z.number().positive().optional(),
  steps: z.int().nonnegative().optional(),
  heartRateAvg: z.number().nonnegative().optional(),
  notes: z.string().trim().optional(),
});

export const createActivitySchema = recordFields.extend({ clientRequestId: nonEmpty.max(128) });
export const patchActivitySchema = recordFields.partial().extend({ distanceKm: z.number().positive().nullable().optional() })
  .refine((input) => Object.values(input).some((value) => value !== undefined), "At least one activity field is required");
export const activityStepsSchema = z.strictObject({
  localDate: z.iso.date(),
  timeZone,
  steps: z.int().nonnegative(),
  source: z.enum(STEP_SOURCES),
  observedAt: timestamp,
});
export const activityDateQuery = z.strictObject({ date: z.iso.date() });
export const activityRecordParams = z.strictObject({
  recordId: z.string().regex(/^[a-f0-9]{24}$/i, "Invalid ObjectId"),
});
export const activityEmptyQuery = z.strictObject({});
export const activityEmptyBody = z.strictObject({}).optional();

export type CreateActivityInput = z.output<typeof createActivitySchema>;
export type PatchActivityInput = z.output<typeof patchActivitySchema>;
export type ActivityStepsInput = z.output<typeof activityStepsSchema>;
