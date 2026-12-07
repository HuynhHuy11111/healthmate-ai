import { createHash } from "node:crypto";
import ActivityRecordModel, { type ActivityRecord } from "../models/ActivityRecord.js";
import DailyStepLogModel, { type DailyStepLog } from "../models/DailyStepLog.js";
import {
  activityLocalDate, type ActivityStepsInput, type CreateActivityInput, type PatchActivityInput,
} from "../controllers/activity.validation.js";

const isDuplicateKey = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "code" in error && error.code === 11000;

const toRecord = ({
  _id, localDate, timeZone, title, category, startedAt, durationMinutes, caloriesBurned,
  calorieSource, distanceKm, steps, heartRateAvg, notes, createdAt, updatedAt,
}: ActivityRecord & { _id: { toString(): string } }) => ({
  id: _id.toString(), localDate, timeZone, title, category, startedAt, durationMinutes,
  caloriesBurned, calorieSource, distanceKm, steps, heartRateAvg, notes, createdAt, updatedAt,
});

const toStepLog = ({
  _id, localDate, timeZone, steps, source, observedAt, createdAt, updatedAt,
}: DailyStepLog & { _id: { toString(): string } }) => ({
  id: _id.toString(), localDate, timeZone, steps, source, observedAt, createdAt, updatedAt,
});

const summarize = (
  records: Pick<ActivityRecord, "caloriesBurned" | "durationMinutes" | "distanceKm">[],
  steps: number,
) => records.reduce((total, record) => ({
  ...total,
  caloriesBurned: total.caloriesBurned + record.caloriesBurned,
  totalDurationMinutes: total.totalDurationMinutes + record.durationMinutes,
  totalDistanceKm: total.totalDistanceKm + (record.distanceKm ?? 0),
}), { steps, caloriesBurned: 0, totalDurationMinutes: 0, totalDistanceKm: 0, activityCount: records.length });

export const getDailyActivity = async (userId: string, localDate: string) => {
  const filter = { userId, localDate };
  const [records, stepLog] = await Promise.all([
    ActivityRecordModel.find(filter).sort({ startedAt: 1, _id: 1 }).lean().exec(),
    DailyStepLogModel.findOne(filter).lean().exec(),
  ]);
  return { records: records.map(toRecord), stepLog: stepLog ? toStepLog(stepLog) : null,
    summary: summarize(records, stepLog?.steps ?? 0) };
};

export const getWeeklyActivity = async (userId: string, date: string) => {
  // Shift date labels as calendar days. These are not UTC boundaries for workout timestamps.
  const end = new Date(`${date}T00:00:00.000Z`);
  const dates = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(end);
    day.setUTCDate(end.getUTCDate() - 6 + index);
    return day.toISOString().split("T")[0];
  });
  const filter = { userId, localDate: { $in: dates } };
  const [records, stepLogs] = await Promise.all([
    ActivityRecordModel.find(filter).lean().exec(),
    DailyStepLogModel.find(filter).lean().exec(),
  ]);
  return dates.map((localDate) => ({
    localDate,
    ...summarize(records.filter((record) => record.localDate === localDate),
      stepLogs.find((log) => log.localDate === localDate)?.steps ?? 0),
  }));
};

export const createActivity = async (userId: string, input: CreateActivityInput) => {
  const {
    title, category, startedAt, timeZone, durationMinutes, caloriesBurned, calorieSource,
    distanceKm, steps, heartRateAvg, notes, clientRequestId,
  } = input;
  const createRequestHash = createHash("sha256").update(JSON.stringify([
    title, category, startedAt.toISOString(), timeZone, durationMinutes, caloriesBurned,
    calorieSource, distanceKm, steps, heartRateAvg, notes,
  ])).digest("hex");
  await ActivityRecordModel.init();
  try {
    const record = await ActivityRecordModel.create({
      ...input, userId, localDate: activityLocalDate(startedAt, timeZone), createRequestHash,
    });
    return { kind: "created", record: toRecord(record) } as const;
  } catch (error: unknown) {
    if (!isDuplicateKey(error)) throw error;
    const record = await ActivityRecordModel.findOne({ userId, clientRequestId }).lean().exec();
    if (!record || record.createRequestHash !== createRequestHash) return { kind: "conflict" } as const;
    return { kind: "replayed", record: toRecord(record) } as const;
  }
};

export const getActivity = async (userId: string, recordId: string) => {
  const record = await ActivityRecordModel.findOne({ _id: recordId, userId }).lean().exec();
  return record ? toRecord(record) : null;
};

export const updateActivity = async (userId: string, recordId: string, input: PatchActivityInput) => {
  const owner = { _id: recordId, userId };
  const options = { new: true, runValidators: true };
  const { distanceKm, ...fields } = input;
  const set = { ...fields, ...(typeof distanceKm === "number" ? { distanceKm } : {}) };
  const unset = distanceKm === null ? { $unset: { distanceKm: 1 } } : {};
  if (input.startedAt === undefined && input.timeZone === undefined) {
    const record = await ActivityRecordModel.findOneAndUpdate(owner, { $set: set, ...unset }, options).lean().exec();
    return record ? toRecord(record) : null;
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await ActivityRecordModel.findOne(owner).lean().exec();
    if (!current) return null;
    const localDate = activityLocalDate(input.startedAt ?? current.startedAt, input.timeZone ?? current.timeZone);
    const record = await ActivityRecordModel.findOneAndUpdate(
      { ...owner, startedAt: current.startedAt, timeZone: current.timeZone },
      { $set: { ...set, localDate }, ...unset }, options,
    ).lean().exec();
    if (record) return toRecord(record);
  }
  if (!(await ActivityRecordModel.exists(owner))) return null;
  throw new Error("Concurrent activity update");
};

export const deleteActivity = async (userId: string, recordId: string): Promise<boolean> =>
  (await ActivityRecordModel.deleteOne({ _id: recordId, userId }).exec()).deletedCount === 1;

export const upsertDailySteps = async (userId: string, input: ActivityStepsInput) => {
  const { localDate, observedAt, ...values } = input;
  const owner = { userId, localDate };
  const filter = { ...owner, observedAt: { $lt: observedAt } };
  const update = { $set: { ...values, observedAt }, $setOnInsert: owner };
  const options = { new: true, runValidators: true };
  await DailyStepLogModel.init();
  let applied: boolean;
  let log;
  try {
    log = await DailyStepLogModel.findOneAndUpdate(filter, update, { ...options, upsert: true }).lean().exec();
    applied = Boolean(log);
  } catch (error: unknown) {
    if (!isDuplicateKey(error)) throw error;
    // A concurrent insert, equal timestamp, or older observation can hit the unique index.
    log = await DailyStepLogModel.findOneAndUpdate(filter, { $set: update.$set }, options).lean().exec();
    applied = Boolean(log);
    log ??= await DailyStepLogModel.findOne(owner).lean().exec();
  }
  if (!log) throw new Error("Daily step log unavailable after sync");
  return { stepLog: toStepLog(log), applied };
};
