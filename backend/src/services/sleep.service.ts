import { createHash } from "node:crypto";
import SleepRecordModel, { deriveSleepFields, type SleepRecord } from "../models/SleepRecord.js";
import type { CreateSleepInput, PatchSleepInput } from "../controllers/sleep.validation.js";

const toRecord = ({ _id, startedAt, endedAt, localDate, timeZone, durationMinutes, quality, note, createdAt, updatedAt }:
  SleepRecord & { _id: { toString(): string } }) => ({
  id: _id.toString(), startedAt, endedAt, localDate, timeZone, durationMinutes, quality, note, createdAt, updatedAt,
});

const summarize = (records: Pick<SleepRecord, "durationMinutes">[]) => {
  const totalSleepMinutes = records.reduce((total, record) => total + record.durationMinutes, 0);
  return { totalSleepMinutes, totalSleepHours: totalSleepMinutes / 60, recordsCount: records.length };
};

export const getDailySleep = async (userId: string, localDate: string) => {
  const records = await SleepRecordModel.find({ userId, localDate }).sort({ endedAt: -1, _id: -1 }).lean().exec();
  return { localDate, records: records.map(toRecord), summary: summarize(records) };
};

export const getWeeklySleep = async (userId: string, date: string) => {
  const end = new Date(`${date}T00:00:00Z`);
  const dates = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(end);
    day.setUTCDate(end.getUTCDate() - 6 + index);
    return day.toISOString().slice(0, 10);
  });
  const records = await SleepRecordModel.find({ userId, localDate: { $in: dates } }).lean().exec();
  return { days: dates.map((localDate) => ({ localDate, ...summarize(records.filter((record) => record.localDate === localDate)) })) };
};

export const createSleep = async (userId: string, input: CreateSleepInput) => {
  const { startedAt, endedAt, timeZone, quality, note, clientRequestId } = input;
  const fields = deriveSleepFields(startedAt, endedAt, timeZone);
  if (!fields) return { kind: "invalid" } as const;
  const createRequestHash = createHash("sha256")
    .update(JSON.stringify([startedAt, endedAt, timeZone, quality, note])).digest("hex");
  await SleepRecordModel.init();
  try {
    const record = await SleepRecordModel.create({ ...input, ...fields, userId, createRequestHash });
    return { kind: "created", record: toRecord(record) } as const;
  } catch (error: unknown) {
    if (!error || typeof error !== "object" || !("code" in error) || error.code !== 11000) throw error;
    const record = await SleepRecordModel.findOne({ userId, clientRequestId }).lean().exec();
    if (!record) throw error;
    return record.createRequestHash === createRequestHash
      ? { kind: "replayed", record: toRecord(record) } as const : { kind: "conflict" } as const;
  }
};

export const getSleep = async (userId: string, recordId: string) => {
  const record = await SleepRecordModel.findOne({ userId, _id: recordId }).lean().exec();
  return record ? toRecord(record) : null;
};

export const updateSleep = async (userId: string, recordId: string, input: PatchSleepInput) => {
  const owner = { userId, _id: recordId };
  const { quality, note, ...timestamps } = input;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await SleepRecordModel.findOne(owner).lean().exec();
    if (!current) return { kind: "missing" } as const;
    const { startedAt = current.startedAt, endedAt = current.endedAt, timeZone = current.timeZone } = timestamps;
    const fields = deriveSleepFields(startedAt, endedAt, timeZone);
    if (!fields) return { kind: "invalid" } as const;
    const record = await SleepRecordModel.findOneAndUpdate(
      { ...owner, startedAt: current.startedAt, endedAt: current.endedAt, timeZone: current.timeZone },
      {
        $set: { ...fields, startedAt, endedAt, timeZone, quality: quality ?? undefined, note: note ?? undefined },
        $unset: { ...(quality === null ? { quality: 1 } : {}), ...(note === null ? { note: 1 } : {}) },
      },
      { new: true, runValidators: true },
    ).lean().exec();
    if (record) return { kind: "updated", record: toRecord(record) } as const;
  }
  return { kind: "conflict" } as const;
};

export const deleteSleep = async (userId: string, recordId: string) =>
  (await SleepRecordModel.deleteOne({ userId, _id: recordId }).exec()).deletedCount === 1;
