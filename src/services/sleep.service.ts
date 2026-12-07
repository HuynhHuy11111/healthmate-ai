import { ApiError, apiClient } from '@/services/apiClient';
import { getToken } from '@/services/tokenStorage';
import type { CreateSleepRecordInput, PatchSleepRecordInput, RemoteSleepRecord,
  SleepDailyResponse, SleepSummary, SleepWeeklyResponse } from '@/types/sleep';

const invalid = () => new ApiError('Invalid sleep response', 'invalid-response');
const badInput = () => new ApiError('Invalid sleep request', 'http', { status: 400 });
const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const isId = (x: unknown): x is string => typeof x === 'string' && /^[a-f0-9]{24}$/i.test(x);
const isTime = (x: unknown): x is string => typeof x === 'string' && Number.isFinite(Date.parse(x)) &&
  new Date(x).toISOString() === x;
const dateTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const requireDate = (date: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(dateTime(date)) ||
    new Date(dateTime(date)).toISOString().slice(0, 10) !== date) throw badInput();
  return date;
};
const recordPath = (id: string) => {
  if (!isId(id)) throw badInput();
  return `/sleep/records/${id}`;
};
const auth = async (current?: () => boolean) => {
  const token = await getToken();
  if (!token?.trim() || (current && !current())) throw new ApiError('Sign in to access sleep records', 'http', { status: 401 });
  return { token };
};
const read = (value: unknown) => {
  if (!isObject(value) || value.success !== true || typeof value.message !== 'string' || !isObject(value.data)) throw invalid();
  return value.data;
};
const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isSummary = (value: unknown): value is SleepSummary => isObject(value) &&
  nonnegative(value.totalSleepMinutes) && value.totalSleepHours === value.totalSleepMinutes / 60 &&
  nonnegative(value.recordsCount) && Number.isSafeInteger(value.recordsCount) &&
  (value.recordsCount !== 0 || value.totalSleepMinutes === 0);
const isRecord = (value: unknown): value is RemoteSleepRecord => {
  if (!isObject(value) || !isId(value.id) || !isTime(value.startedAt) || !isTime(value.endedAt) ||
    !isTime(value.createdAt) || !isTime(value.updatedAt) || typeof value.timeZone !== 'string' ||
    /^[+-]/.test(value.timeZone) || (value.note !== undefined && typeof value.note !== 'string') ||
    (value.quality !== undefined && value.quality !== 'good' && value.quality !== 'fair' && value.quality !== 'poor')) return false;
  const elapsed = Date.parse(value.endedAt) - Date.parse(value.startedAt);
  if (elapsed <= 0 || value.durationMinutes !== elapsed / 60_000) return false;
  try {
    const parts = new Intl.DateTimeFormat('en', { timeZone: value.timeZone,
      calendar: 'iso8601', numberingSystem: 'latn', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date(value.endedAt));
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)!.value;
    return value.localDate === `${part('year').padStart(4, '0')}-${part('month')}-${part('day')}`;
  } catch { return false; }
};
const readRecord = (value: unknown, id?: string) => {
  const { record } = read(value);
  if (!isRecord(record) || (id && record.id.toLowerCase() !== id.toLowerCase())) throw invalid();
  return record;
};
const bodyFields = ({ startedAt, endedAt, timeZone, quality, note }: PatchSleepRecordInput | CreateSleepRecordInput) =>
  ({ startedAt, endedAt, timeZone, quality, note });

export const getDailySleep = async (date: string): Promise<SleepDailyResponse> => {
  const { localDate, records, summary } = read(await apiClient.get<unknown>(
    `/sleep/daily?date=${requireDate(date)}`, await auth()));
  if (localDate !== date || !Array.isArray(records) ||
    !records.every((row): row is RemoteSleepRecord => isRecord(row) && row.localDate === date) ||
    !isSummary(summary) || summary.recordsCount !== records.length ||
    summary.totalSleepMinutes !== records.reduce((sum, row) => sum + row.durationMinutes, 0)) throw invalid();
  return { localDate, records, summary };
};
export const getWeeklySleep = async (date: string): Promise<SleepWeeklyResponse> => {
  const { days } = read(await apiClient.get<unknown>(`/sleep/weekly?date=${requireDate(date)}`, await auth()));
  if (!Array.isArray(days) || days.length !== 7 || !days.every(
    (day, i): day is SleepWeeklyResponse['days'][number] => isObject(day) && isSummary(day) &&
      day.localDate === new Date(dateTime(date) - (6 - i) * 86_400_000).toISOString().slice(0, 10))) throw invalid();
  return { days };
};
export const createSleepRecord = async (input: CreateSleepRecordInput, current?: () => boolean) => {
  if (!input.clientRequestId.trim() || input.clientRequestId.trim().length > 128) throw badInput();
  return readRecord(await apiClient.post<unknown>('/sleep/records', {
    ...await auth(current), body: { ...bodyFields(input), clientRequestId: input.clientRequestId },
  }));
};
export const getSleepRecordById = async (id: string) =>
  readRecord(await apiClient.get<unknown>(recordPath(id), await auth()), id);
export const patchSleepRecord = async (id: string, input: PatchSleepRecordInput, current?: () => boolean) => {
  const body = bodyFields(input);
  if (Object.values(body).every((value) => value === undefined)) throw badInput();
  return readRecord(await apiClient.patch<unknown>(recordPath(id), { ...await auth(current), body }), id);
};
export const deleteSleepRecord = async (id: string, current?: () => boolean) => {
  const result = read(await apiClient.delete<unknown>(recordPath(id), await auth(current)));
  if (!isId(result.id) || result.id.toLowerCase() !== id.toLowerCase()) throw invalid();
  return { id: result.id };
};
