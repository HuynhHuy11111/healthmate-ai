import { ApiError, apiClient } from '@/services/apiClient';
import { getToken } from '@/services/tokenStorage';
import type {
  HealthProfileGetResponse,
  HealthProfileInput,
  HealthProfileMutationResponse,
  HealthProfilePatchInput,
  HealthProfileRecord,
} from '@/types/healthProfile';

const path = '/health-profile';

const requireToken = async (): Promise<string> => {
  const token = await getToken();
  if (!token?.trim()) {
    throw new ApiError('Sign in to access your health profile', 'http', { status: 401 });
  }
  return token;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isIsoDateTime = (value: unknown): boolean => {
  if (typeof value !== 'string') return false;
  const timestamp = Date.parse(value);
  // The backend serializes Date objects as canonical UTC ISO strings.
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
};

const isHealthProfile = (value: unknown): value is HealthProfileRecord => {
  if (!isObject(value)) return false;

  const {
    id, age, gender, heightCm, weightKg, targetWeightKg, activityLevel, healthGoal,
    dailyWaterTargetMl, dailyStepTarget, bmi, tdee, dailyCalorieTarget,
    onboardingCompleted, createdAt, updatedAt,
  } = value;

  return (
    typeof id === 'string' && id.trim().length > 0 &&
    Number.isInteger(age) &&
    Number.isInteger(dailyWaterTargetMl) &&
    Number.isInteger(dailyStepTarget) &&
    [heightCm, weightKg, targetWeightKg, bmi, tdee, dailyCalorieTarget].every(Number.isFinite) &&
    (gender === 'male' || gender === 'female' || gender === 'other') &&
    (activityLevel === 'sedentary' || activityLevel === 'light' ||
      activityLevel === 'moderate' || activityLevel === 'very_active') &&
    (healthGoal === 'weight_loss' || healthGoal === 'muscle_gain' ||
      healthGoal === 'maintenance' || healthGoal === 'endurance') &&
    typeof onboardingCompleted === 'boolean' &&
    isIsoDateTime(createdAt) &&
    isIsoDateTime(updatedAt)
  );
};

const invalidResponse = (): ApiError =>
  new ApiError('The health profile API returned an invalid response', 'invalid-response');

const parseGetResponse = (value: unknown): HealthProfileGetResponse => {
  if (
    !isObject(value) ||
    value.success !== true ||
    typeof value.message !== 'string' ||
    !isObject(value.data)
  ) {
    throw invalidResponse();
  }

  const { profile } = value.data;
  if (profile !== null && !isHealthProfile(profile)) {
    throw invalidResponse();
  }

  return { success: true, message: value.message, data: { profile } };
};

const parseMutationResponse = (value: unknown): HealthProfileMutationResponse => {
  const { message, data: { profile } } = parseGetResponse(value);
  if (profile === null) throw invalidResponse();
  return { success: true, message, data: { profile } };
};

// Select writable fields explicitly because TypeScript objects can carry extra keys.
const selectWritableFields = (input: HealthProfilePatchInput) => ({
  age: input.age,
  gender: input.gender,
  heightCm: input.heightCm,
  weightKg: input.weightKg,
  targetWeightKg: input.targetWeightKg,
  activityLevel: input.activityLevel,
  healthGoal: input.healthGoal,
  dailyWaterTargetMl: input.dailyWaterTargetMl,
  dailyStepTarget: input.dailyStepTarget,
});

export const getHealthProfile = async (): Promise<HealthProfileGetResponse> => {
  const token = await requireToken();
  return parseGetResponse(await apiClient.get<unknown>(path, { token }));
};

export const putHealthProfile = async (
  input: HealthProfileInput,
): Promise<HealthProfileMutationResponse> => {
  const token = await requireToken();
  const body = selectWritableFields(input);
  return parseMutationResponse(await apiClient.put<unknown>(path, { token, body }));
};

export const patchHealthProfile = async (
  input: HealthProfilePatchInput,
): Promise<HealthProfileMutationResponse> => {
  const token = await requireToken();
  const body = selectWritableFields(input);
  if (Object.values(body).every((value) => value === undefined)) {
    throw new ApiError('At least one health profile field is required', 'http', { status: 400 });
  }
  return parseMutationResponse(await apiClient.patch<unknown>(path, { token, body }));
};
