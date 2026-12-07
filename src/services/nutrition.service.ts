import { ApiError, apiClient } from '@/services/apiClient';
import { getToken } from '@/services/tokenStorage';
import type {
  CreateNutritionMealInput,
  CreateNutritionWaterInput,
  DailyNutritionResponse,
  NutritionDeleteResult,
  NutritionItem,
  NutritionMeal,
  NutritionWaterLog,
  PatchNutritionMealInput,
  UpdateNutritionWaterTotalInput,
} from '@/types/nutrition';

const path = '/nutrition';

const requireToken = async (): Promise<string> => {
  const token = await getToken();
  if (!token?.trim()) {
    throw new ApiError('Sign in to access your nutrition records', 'http', { status: 401 });
  }
  return token;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;
const isOptionalString = (value: unknown): boolean =>
  value === undefined || isNonEmptyString(value);
const isNonNegative = (value: unknown): boolean =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isObjectId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

const isCalendarDate = (value: unknown): boolean => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const isIsoDateTime = (value: unknown): boolean => {
  if (typeof value !== 'string') return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
};

const isTimeZone = (value: unknown): boolean => {
  if (!isNonEmptyString(value) || /^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

const hasRecordMetadata = (value: Record<string, unknown>): boolean =>
  isObjectId(value.id) &&
  isCalendarDate(value.localDate) &&
  isIsoDateTime(value.occurredAt) &&
  isTimeZone(value.timeZone) &&
  isIsoDateTime(value.createdAt) &&
  isIsoDateTime(value.updatedAt);

const isNutritionItem = (value: unknown): value is NutritionItem => {
  if (!isObject(value) || !isObject(value.nutritionPerServing)) return false;
  const { servingMultiplier, nutritionPerServing } = value;
  const { calories, proteinG, carbsG, fatG } = nutritionPerServing;
  return isNonEmptyString(value.itemId) &&
    isOptionalString(value.catalogFoodId) &&
    isNonEmptyString(value.name) &&
    isNonEmptyString(value.servingSize) &&
    isOptionalString(value.category) &&
    typeof servingMultiplier === 'number' && Number.isFinite(servingMultiplier) && servingMultiplier > 0 &&
    [calories, proteinG, carbsG, fatG].every(isNonNegative);
};

const isMeal = (value: unknown): value is NutritionMeal => {
  if (!isObject(value) || !hasRecordMetadata(value)) return false;
  const { type } = value;
  return (type === 'breakfast' || type === 'lunch' || type === 'dinner' || type === 'snack') &&
    isNonEmptyString(value.title) &&
    typeof value.completed === 'boolean' &&
    Array.isArray(value.items) && value.items.every(isNutritionItem);
};

const isWaterLog = (value: unknown): value is NutritionWaterLog =>
  isObject(value) && hasRecordMetadata(value) &&
  typeof value.amountMl === 'number' && Number.isSafeInteger(value.amountMl) &&
  value.amountMl > 0 && isOptionalString(value.clientRequestId);

const isDailyNutrition = (value: unknown): value is DailyNutritionResponse => {
  if (!isObject(value) || !isObject(value.summary)) return false;
  const { caloriesConsumed, proteinG, carbsG, fatG, waterConsumedMl } = value.summary;
  return Array.isArray(value.meals) && value.meals.every(isMeal) &&
    typeof value.waterRevision === 'number' && Number.isSafeInteger(value.waterRevision) &&
    value.waterRevision >= 0 &&
    Array.isArray(value.waterLogs) && value.waterLogs.every(isWaterLog) &&
    [caloriesConsumed, proteinG, carbsG, fatG, waterConsumedMl].every(isNonNegative) &&
    Number.isInteger(waterConsumedMl);
};

const invalidResponse = (): ApiError =>
  new ApiError('The nutrition API returned an invalid response', 'invalid-response');

const readData = (response: unknown): Record<string, unknown> => {
  if (!isObject(response) || response.success !== true ||
    typeof response.message !== 'string' || !isObject(response.data)) {
    throw invalidResponse();
  }
  return response.data;
};

const readMeal = (response: unknown): NutritionMeal => {
  const { meal } = readData(response);
  if (!isMeal(meal)) throw invalidResponse();
  return meal;
};

const readDeleteResult = (response: unknown): NutritionDeleteResult => {
  const { id } = readData(response);
  if (!isObjectId(id)) throw invalidResponse();
  return { id };
};

const requireId = (id: string): string => {
  if (!isObjectId(id)) {
    throw new ApiError('Invalid nutrition record ID', 'http', { status: 400 });
  }
  return id;
};

const selectMealFields = (input: Partial<CreateNutritionMealInput>) => ({
  type: input.type,
  title: input.title,
  occurredAt: input.occurredAt,
  timeZone: input.timeZone,
  completed: input.completed,
  items: input.items?.map((item) => ({
    itemId: item.itemId,
    catalogFoodId: item.catalogFoodId,
    name: item.name,
    servingSize: item.servingSize,
    servingMultiplier: item.servingMultiplier,
    category: item.category,
    nutritionPerServing: {
      calories: item.nutritionPerServing.calories,
      proteinG: item.nutritionPerServing.proteinG,
      carbsG: item.nutritionPerServing.carbsG,
      fatG: item.nutritionPerServing.fatG,
    },
  })),
});

export const getDailyNutrition = async (date: string): Promise<DailyNutritionResponse> => {
  const token = await requireToken();
  if (!isCalendarDate(date)) {
    throw new ApiError('Date must be a valid YYYY-MM-DD calendar date', 'http', { status: 400 });
  }
  let response: unknown;
  try {
    response = await apiClient.get<unknown>(`${path}/daily?date=${encodeURIComponent(date)}`, { token });
  } catch (error: unknown) {
    if (__DEV__ && error instanceof ApiError && error.status === 401) {
      // Compare with the exact same token snapshot without logging it or changing storage.
      void apiClient.get<unknown>('/auth/me', { token }).then(
        () => console.info('[Nutrition auth check]', { nutrition: 401, authMe: 'ok' }),
        (probeError: unknown) => console.info('[Nutrition auth check]', {
          nutrition: 401,
          authMe: probeError instanceof ApiError ? probeError.status ?? probeError.kind : 'unexpected',
        }),
      );
    }
    throw error;
  }
  const data = readData(response);
  if (!isDailyNutrition(data)) throw invalidResponse();
  const { meals, waterLogs, summary } = data;
  if (
    meals.some((meal) => meal.localDate !== date) ||
    waterLogs.some((log) => log.localDate !== date) ||
    new Set(waterLogs.map((log) => log.id)).size !== waterLogs.length ||
    waterLogs.reduce((total, log) => total + log.amountMl, 0) !== summary.waterConsumedMl
  ) {
    throw invalidResponse();
  }
  return data;
};


const requireMealSession = async (current?: () => boolean) => {
  const token = await requireToken();
  if (current && !current()) throw new ApiError('Nutrition session changed', 'http', { status: 401 });
  return token;
};

export const createNutritionMeal = async (input: CreateNutritionMealInput, current?: () => boolean): Promise<NutritionMeal> => {
  const token = await requireMealSession(current);
  const body = { ...selectMealFields(input), clientRequestId: input.clientRequestId };
  return readMeal(await apiClient.post<unknown>(`${path}/meals`, { token, body }));
};

export const getNutritionMealById = async (mealId: string): Promise<NutritionMeal> => {
  const token = await requireToken();
  return readMeal(await apiClient.get<unknown>(`${path}/meals/${requireId(mealId)}`, { token }));
};

export const patchNutritionMeal = async (
  mealId: string,
  input: PatchNutritionMealInput,
  current?: () => boolean,
): Promise<NutritionMeal> => {
  const token = await requireMealSession(current);
  const body = selectMealFields(input);
  if (Object.values(body).every((value) => value === undefined)) {
    throw new ApiError('At least one meal field is required', 'http', { status: 400 });
  }
  return readMeal(await apiClient.patch<unknown>(`${path}/meals/${requireId(mealId)}`, { token, body }));
};

export const deleteNutritionMeal = async (mealId: string, current?: () => boolean): Promise<NutritionDeleteResult> => {
  const token = await requireMealSession(current);
  return readDeleteResult(await apiClient.delete<unknown>(`${path}/meals/${requireId(mealId)}`, { token }));
};

export const createNutritionWaterLog = async (input: CreateNutritionWaterInput): Promise<NutritionWaterLog> => {
  const token = await requireToken();
  const { occurredAt, timeZone, amountMl, clientRequestId } = input;
  const response = await apiClient.post<unknown>(`${path}/water`, {
    token,
    body: { occurredAt, timeZone, amountMl, clientRequestId },
  });
  const { waterLog } = readData(response);
  if (!isWaterLog(waterLog)) throw invalidResponse();
  return waterLog;
};

export const deleteNutritionWaterLog = async (waterId: string): Promise<NutritionDeleteResult> => {
  const token = await requireToken();
  return readDeleteResult(await apiClient.delete<unknown>(`${path}/water/${requireId(waterId)}`, { token }));
};

export const updateNutritionWaterTotal = async (input: UpdateNutritionWaterTotalInput) => {
  const token = await requireToken();
  const { date, occurredAt, timeZone, waterConsumedMl, expectedRevision, clientRequestId } = input;
  const response = await apiClient.put<unknown>(`${path}/water/total`, {
    token, body: { date, occurredAt, timeZone, waterConsumedMl, expectedRevision, clientRequestId },
  });
  const data = readData(response);
  if (data.date !== date || data.waterConsumedMl !== waterConsumedMl) throw invalidResponse();
  return { date, waterConsumedMl };
};
