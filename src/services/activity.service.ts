import { ApiError, apiClient } from '@/services/apiClient';
import { getToken } from '@/services/tokenStorage';
import type {
  ActivityDailyResponse,
  ActivityDailySummary,
  ActivityDeleteResult,
  ActivityRecord,
  ActivityWeeklyDay,
  ActivityWeeklyResponse,
  CreateActivityRecordInput,
  DailyStepLog,
  PatchActivityRecordInput,
  UpdateDailyStepsInput,
  UpdateDailyStepsResult,
} from '@/types/activity';

const path = '/activity';

const requireToken = async (): Promise<string> => {
  const token = await getToken();
  if (!token?.trim()) {
    throw new ApiError('Sign in to access your activity records', 'http', { status: 401 });
  }
  return token;
};

const invalidResponse = (): ApiError =>
  new ApiError('The activity API returned an invalid response', 'invalid-response');

const invalidInput = (message: string): ApiError =>
  new ApiError(message, 'http', { status: 400 });

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

const dateKeyTime = (date: string): number => Date.parse(`${date}T00:00:00.000Z`);

const isCalendarDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = dateKeyTime(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
};

const isIsoDateTime = (value: unknown): boolean => {
  if (typeof value !== 'string') return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
};

const isTimeZone = (value: unknown): boolean => {
  if (typeof value !== 'string' || !value.trim() || /^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

const isNonNegative = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const isNonNegativeInteger = (value: unknown): value is number =>
  isNonNegative(value) && Number.isSafeInteger(value);

const hasMetadata = (value: Record<string, unknown>): boolean =>
  isId(value.id) && isCalendarDate(value.localDate) && isTimeZone(value.timeZone) &&
  isIsoDateTime(value.createdAt) && isIsoDateTime(value.updatedAt);

const isActivityRecord = (value: unknown): value is ActivityRecord => {
  if (!isObject(value) || !hasMetadata(value)) return false;
  const { category, calorieSource } = value;
  return typeof value.title === 'string' && value.title.trim().length > 0 &&
    (category === 'cardio' || category === 'strength' || category === 'flexibility' ||
      category === 'hiit' || category === 'sport') &&
    (calorieSource === 'estimated' || calorieSource === 'manual' || calorieSource === 'device') &&
    isIsoDateTime(value.startedAt) &&
    isNonNegativeInteger(value.durationMinutes) && value.durationMinutes > 0 &&
    isNonNegative(value.caloriesBurned) &&
    (value.distanceKm === undefined || isNonNegative(value.distanceKm)) &&
    (value.steps === undefined || isNonNegativeInteger(value.steps)) &&
    (value.heartRateAvg === undefined || isNonNegative(value.heartRateAvg)) &&
    (value.notes === undefined || typeof value.notes === 'string');
};

const isDailyStepLog = (value: unknown): value is DailyStepLog =>
  isObject(value) && hasMetadata(value) && isIsoDateTime(value.observedAt) &&
  isNonNegativeInteger(value.steps) && (value.source === 'manual' || value.source === 'device');

const isSummary = (value: unknown): value is ActivityDailySummary =>
  isObject(value) && isNonNegativeInteger(value.steps) &&
  isNonNegative(value.caloriesBurned) && isNonNegativeInteger(value.totalDurationMinutes) &&
  isNonNegative(value.totalDistanceKm) && isNonNegativeInteger(value.activityCount);

const isWeeklyDay = (value: unknown): value is ActivityWeeklyDay =>
  isObject(value) && isCalendarDate(value.localDate) && isSummary(value);

const readData = (response: unknown): Record<string, unknown> => {
  if (!isObject(response) || response.success !== true ||
    typeof response.message !== 'string' || !isObject(response.data)) throw invalidResponse();
  return response.data;
};

const readRecord = (response: unknown, requestedId?: string): ActivityRecord => {
  const { record } = readData(response);
  if (!isActivityRecord(record) ||
    (requestedId !== undefined && record.id.toLowerCase() !== requestedId.toLowerCase())) {
    throw invalidResponse();
  }
  return record;
};

const requireDate = (date: string): string => {
  if (!isCalendarDate(date)) throw invalidInput('Date must be a valid YYYY-MM-DD calendar date');
  return date;
};

const recordPath = (recordId: string): string => {
  if (!isId(recordId)) throw invalidInput('Invalid activity record ID');
  return `${path}/records/${recordId}`;
};

const selectRecordFields = (input: Partial<CreateActivityRecordInput> | PatchActivityRecordInput) => ({
  title: input.title,
  category: input.category,
  startedAt: input.startedAt,
  timeZone: input.timeZone,
  durationMinutes: input.durationMinutes,
  caloriesBurned: input.caloriesBurned,
  calorieSource: input.calorieSource,
  distanceKm: input.distanceKm,
  steps: input.steps,
  heartRateAvg: input.heartRateAvg,
  notes: input.notes,
});

export const getDailyActivity = async (date: string): Promise<ActivityDailyResponse> => {
  const token = await requireToken();
  const { records, stepLog, summary } = readData(
    await apiClient.get<unknown>(`${path}/daily?date=${requireDate(date)}`, { token }),
  );
  if (!Array.isArray(records) || !records.every(
    (record): record is ActivityRecord => isActivityRecord(record) && record.localDate === date,
  ) || (stepLog !== null && (!isDailyStepLog(stepLog) || stepLog.localDate !== date)) ||
    !isSummary(summary)) throw invalidResponse();
  const totalDurationMinutes = records.reduce((total, record) => total + record.durationMinutes, 0);
  const totalDistanceKm = records.reduce((total, record) => total + (record.distanceKm ?? 0), 0);
  // Allow different addition orders without accepting a conflicting daily snapshot.
  const distanceTolerance = Number.EPSILON * Math.max(1, totalDistanceKm) * Math.max(1, records.length);
  if (summary.activityCount !== records.length || summary.totalDurationMinutes !== totalDurationMinutes ||
    !Number.isFinite(totalDistanceKm) || Math.abs(summary.totalDistanceKm - totalDistanceKm) > distanceTolerance) {
    throw invalidResponse();
  }
  return { records, stepLog, summary };
};

export const getWeeklyActivity = async (date: string): Promise<ActivityWeeklyResponse> => {
  const token = await requireToken();
  const { days } = readData(
    await apiClient.get<unknown>(`${path}/weekly?date=${requireDate(date)}`, { token }),
  );
  const end = dateKeyTime(date);
  if (!Array.isArray(days) || days.length !== 7 || !days.every(
    (day, index): day is ActivityWeeklyDay =>
      isWeeklyDay(day) && dateKeyTime(day.localDate) === end - (6 - index) * 86_400_000,
  )) throw invalidResponse();
  return { days };
};

export const createActivityRecord = async (input: CreateActivityRecordInput): Promise<ActivityRecord> => {
  const token = await requireToken();
  const { clientRequestId } = input;
  if (typeof clientRequestId !== 'string' || !clientRequestId.trim() || clientRequestId.trim().length > 128) {
    throw invalidInput('A valid clientRequestId is required to create an activity');
  }
  const body = { ...selectRecordFields(input), clientRequestId };
  return readRecord(await apiClient.post<unknown>(`${path}/records`, { token, body }));
};

export const getActivityRecordById = async (recordId: string): Promise<ActivityRecord> => {
  const token = await requireToken();
  return readRecord(await apiClient.get<unknown>(recordPath(recordId), { token }), recordId);
};

export const patchActivityRecord = async (
  recordId: string, input: PatchActivityRecordInput,
): Promise<ActivityRecord> => {
  const token = await requireToken();
  const body = selectRecordFields(input);
  if (Object.values(body).every((value) => value === undefined)) {
    throw invalidInput('At least one activity field is required');
  }
  return readRecord(await apiClient.patch<unknown>(recordPath(recordId), { token, body }), recordId);
};

export const deleteActivityRecord = async (recordId: string): Promise<ActivityDeleteResult> => {
  const token = await requireToken();
  const { id } = readData(await apiClient.delete<unknown>(recordPath(recordId), { token }));
  if (!isId(id) || id.toLowerCase() !== recordId.toLowerCase()) throw invalidResponse();
  return { id };
};

export const updateDailySteps = async (input: UpdateDailyStepsInput): Promise<UpdateDailyStepsResult> => {
  const token = await requireToken();
  const { localDate, timeZone, steps, source, observedAt } = input;
  requireDate(localDate);
  if (!isNonNegativeInteger(steps)) throw invalidInput('Steps must be a non-negative integer');
  const { stepLog, applied } = readData(await apiClient.put<unknown>(`${path}/steps`, {
    token, body: { localDate, timeZone, steps, source, observedAt },
  }));
  if (!isDailyStepLog(stepLog) || stepLog.localDate !== localDate || typeof applied !== 'boolean') {
    throw invalidResponse();
  }
  return { stepLog, applied };
};
