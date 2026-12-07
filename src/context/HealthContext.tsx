import React, {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { UserProfile } from '@/types/user';
import { DailyNutrition, FoodItem, MealType } from '@/types/nutrition';
import { DailyActivity, WorkoutRecord, WorkoutCategory } from '@/types/activity';
import { DailySleep, SleepRecord, SleepQuality } from '@/types/sleep';
import { useSleepJournal } from '@/hooks/useSleepJournal';
import { ChatMessage } from '@/types/chat';
import { mockUser } from '@/data/mockUser';
import { mockDailyNutrition } from '@/data/mockNutrition';
import { mockDailyActivity } from '@/data/mockActivity';
import { mockDailySleep } from '@/data/mockSleep';
import { mockChatMessages } from '@/data/mockChat';
import { generateAiHealthResponse } from '@/services/mockAiService';
import { ApiError } from '@/services/apiClient';
import { getHealthProfile, patchHealthProfile, putHealthProfile } from '@/services/healthProfile.service';
import * as nutritionService from '@/services/nutrition.service';
import * as activityService from '@/services/activity.service';
import { displayTime, nutritionEventTime, nutritionLocalDate } from '@/utils/nutritionDisplay';
import { useAuth } from '@/context/AuthContext';
import type {
  CreateNutritionMealInput, CreateNutritionWaterInput, DailyNutritionResponse,
  NutritionDeleteResult, NutritionMeal, NutritionWaterLog, PatchNutritionMealInput,
  UpdateNutritionWaterTotalInput,
} from '@/types/nutrition';
import type {
  HealthProfileInput, HealthProfileMutationResponse, HealthProfilePatchInput, HealthProfileRecord,
} from '@/types/healthProfile';
import type {
  ActivityDailyResponse, ActivityDeleteResult, ActivityRecord, ActivityWeeklyResponse,
  CreateActivityRecordInput, PatchActivityRecordInput, UpdateDailyStepsInput, UpdateDailyStepsResult,
} from '@/types/activity';

type HealthProfile = Omit<UserProfile, 'id' | 'name' | 'email'>;

const createInitialHealthProfile = (): HealthProfile => ({
  avatar: mockUser.avatar,
  age: mockUser.age,
  gender: mockUser.gender,
  heightCm: mockUser.heightCm,
  weightKg: mockUser.weightKg,
  targetWeightKg: mockUser.targetWeightKg,
  activityLevel: mockUser.activityLevel,
  healthGoal: mockUser.healthGoal,
  bmi: mockUser.bmi,
  tdee: mockUser.tdee,
  dailyCalorieTarget: mockUser.dailyCalorieTarget,
  dailyWaterTargetMl: mockUser.dailyWaterTargetMl,
  dailyStepTarget: mockUser.dailyStepTarget,
  streakDays: mockUser.streakDays,
  joinDate: mockUser.joinDate,
});

interface RemoteHealthProfileState {
  healthProfile: HealthProfileRecord | null;
  healthProfileLoading: boolean;
  healthProfileSaving: boolean;
  healthProfileLoadError: string | null;
  healthProfileSaveError: string | null;
  hasLoadedHealthProfile: boolean;
}

const initialRemoteHealthProfile: RemoteHealthProfileState = {
  healthProfile: null,
  healthProfileLoading: false,
  healthProfileSaving: false,
  healthProfileLoadError: null,
  healthProfileSaveError: null,
  hasLoadedHealthProfile: false,
};

const getHealthProfileErrorMessage = (error: unknown): string => {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Your session could not be verified.';
    if (error.kind === 'network') return 'Check your connection and try again.';
    if (error.kind === 'invalid-response') return 'The server returned an invalid health profile.';
  }
  return 'Unable to load your health profile. Please try again.';
};

type NutritionRequestState = {
  userId: string;
  date: string;
} & (
  | { status: 'loading' }
  | { status: 'success'; data: DailyNutritionResponse }
  | { status: 'error'; message: string }
);

const getLocalNutritionDate = (): string => {
  const now = new Date();
  return [String(now.getFullYear()).padStart(4, '0'),
    String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
};

const getNutritionLoadError = (error: unknown): string => {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Không thể xác thực phiên. Vui lòng đăng nhập lại.';
    if (error.kind === 'network') return 'Không thể kết nối máy chủ. Kiểm tra mạng rồi thử lại.';
    if (error.kind === 'invalid-response') return 'Máy chủ trả về dữ liệu dinh dưỡng không hợp lệ.';
    if (error.status === 400) return 'Ngày nhật ký không hợp lệ. Vui lòng chọn lại.';
    if (error.status === 404) return 'Không tìm thấy API nhật ký dinh dưỡng trên máy chủ.';
    return `Không thể tải nhật ký dinh dưỡng (HTTP ${error.status ?? 'không rõ'}). Vui lòng thử lại.`;
  }
  return 'Không thể tải nhật ký dinh dưỡng. Vui lòng thử lại.';
};

type ActivityRequest<Data> = { userId: string; date: string } & (
  | { status: 'loading' }
  | { status: 'success'; data: Data }
  | { status: 'error'; message: string }
);

interface ActivitySession {
  userId: string;
  daily: { requestId: number; date?: string };
  weekly: { requestId: number; date?: string };
}

const getActivityLoadError = (error: unknown): string => {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.';
    if (error.status === 400) return 'Ngày hoạt động không hợp lệ.';
    if (error.kind === 'network') return 'Không thể kết nối máy chủ. Vui lòng thử lại.';
    if (error.kind === 'invalid-response') return 'Máy chủ trả dữ liệu hoạt động không hợp lệ.';
  }
  return 'Không thể tải hoạt động. Vui lòng thử lại.';
};

interface HealthContextType extends RemoteHealthProfileState, ReturnType<typeof useSleepJournal> {
  activityDaily: ActivityDailyResponse | null;
  activityWeekly: ActivityWeeklyResponse | null;
  activityLoading: boolean;
  activityError: string | null;
  activityHasLoaded: boolean;
  activityLoadedDate: string | null;
  activityLoadedUserId: string | null;
  activityWeeklyLoading: boolean;
  activityWeeklyError: string | null;
  activityWeeklyLoadedDate: string | null;
  activityWeeklyLoadedUserId: string | null;
  refreshDailyActivity: (date?: string) => Promise<void>;
  refreshWeeklyActivity: (date?: string) => Promise<void>;
  createActivityRecord: (input: CreateActivityRecordInput) => Promise<ActivityRecord | null>;
  updateActivityRecord: (id: string, input: PatchActivityRecordInput) => Promise<ActivityRecord | null>;
  deleteActivityRecord: (id: string) => Promise<ActivityDeleteResult | null>;
  updateDailySteps: (input: UpdateDailyStepsInput) => Promise<UpdateDailyStepsResult | null>;
  waterIntakeDate: string | null;
  pendingWaterIntake: CreateNutritionWaterInput | null;
  waterIntakeSaving: boolean;
  waterIntakeError: boolean;
  recordWaterIntake: (date: string) => Promise<void>;
  waterTotalDraft: { date: string; amountMl: number } | null;
  waterTotalSaving: boolean;
  waterTotalError: { date: string; message: string } | null;
  selectWaterTotal: (date: string, amountMl: number) => void;
  saveWaterTotal: (date: string) => Promise<void>;
  nutritionDaily: DailyNutritionResponse | null;
  nutritionLoading: boolean;
  nutritionError: string | null;
  nutritionHasLoaded: boolean;
  nutritionLoadedDate: string | null;
  nutritionRequestedDate: string | null;
  nutritionLoadedUserId: string | null;
  refreshDailyNutrition: (date?: string) => Promise<void>;
  ensureDailyNutrition: (date: string) => void;
  createNutritionMeal: (input: CreateNutritionMealInput) => Promise<NutritionMeal | null>;
  updateNutritionMeal: (mealId: string, input: PatchNutritionMealInput) => Promise<NutritionMeal | null>;
  deleteNutritionMeal: (mealId: string) => Promise<NutritionDeleteResult | null>;
  createNutritionWaterLog: (input: CreateNutritionWaterInput) => Promise<NutritionWaterLog | null>;
  deleteNutritionWaterLog: (waterId: string) => Promise<NutritionDeleteResult | null>;
  refreshHealthProfile: () => Promise<void>;
  saveHealthProfile: (input: HealthProfileInput) => Promise<boolean>;
  updateHealthProfile: (input: HealthProfilePatchInput) => Promise<boolean>;
  user: UserProfile | null;
  nutrition: DailyNutrition;
  activity: DailyActivity;
  sleep: DailySleep;
  chatMessages: ChatMessage[];
  isAiTyping: boolean;
  addWater: (ml: number) => void;
  setWaterConsumed: (ml: number) => void;
  toggleMealCompleted: (mealId: string) => void;
  addFoodToMeal: (mealType: MealType, food: FoodItem, servingMultiplier: number) => void;
  recordWorkout: (category: WorkoutCategory, title: string, durationMinutes: number, caloriesBurned: number, distanceKm?: number) => void;
  recordSleep: (bedtime: string, wakeTime: string, durationMinutes: number, quality: SleepQuality, notes?: string) => void;
  sendChatMessage: (text: string) => Promise<void>;
  updateUserGoal: (goal: UserProfile['healthGoal']) => void;
  updateUserProfile: (data: Partial<HealthProfile>) => void;
  resetHealthData: () => void;
}

const HealthContext = createContext<HealthContextType | undefined>(undefined);

export const HealthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { status, authUser } = useAuth();
  const [healthProfile, setHealthProfile] = useState<HealthProfile>(
    createInitialHealthProfile,
  );
  const [nutrition, setNutrition] = useState<DailyNutrition>(mockDailyNutrition);
  const [activity, setActivity] = useState<DailyActivity>(mockDailyActivity);
  const [sleep, setSleep] = useState<DailySleep>(mockDailySleep);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(mockChatMessages);
  const [isAiTyping, setIsAiTyping] = useState<boolean>(false);
  const previousSessionKeyRef = useRef<string | null>(null);
  const sessionVersionRef = useRef(0);
  const accountId = status === 'authenticated' ? authUser?.id ?? null : null;
  const sleepJournal = useSleepJournal(accountId);
  const activitySessionRef = useRef<ActivitySession | null>(null);
  const [dailyActivityRequest, setDailyActivityRequest] = useState<ActivityRequest<ActivityDailyResponse> | null>(null);
  const [weeklyActivityRequest, setWeeklyActivityRequest] = useState<ActivityRequest<ActivityWeeklyResponse> | null>(null);

  const loadActivity = useCallback(async <Data,>(
    period: 'daily' | 'weekly',
    fetch: (date: string) => Promise<Data>,
    write: (state: ActivityRequest<Data>) => void,
    date = nutritionLocalDate(),
  ): Promise<void> => {
    const session = activitySessionRef.current;
    if (!session) return;
    const request = session[period];
    request.date = date;
    const requestId = ++request.requestId;
    const scope = { userId: session.userId, date };
    const isCurrent = () =>
      activitySessionRef.current === session && request.requestId === requestId;

    write({ ...scope, status: 'loading' });
    try {
      const data = await fetch(date);
      if (isCurrent()) write({ ...scope, status: 'success', data });
    } catch (error: unknown) {
      if (isCurrent()) write({ ...scope, status: 'error', message: getActivityLoadError(error) });
    }
  }, []);

  const refreshDailyActivity = useCallback((date?: string) =>
    loadActivity('daily', activityService.getDailyActivity, setDailyActivityRequest, date), [loadActivity]);
  const refreshWeeklyActivity = useCallback((date?: string) =>
    loadActivity('weekly', activityService.getWeeklyActivity, setWeeklyActivityRequest, date), [loadActivity]);

  useLayoutEffect(() => {
    setDailyActivityRequest(null);
    setWeeklyActivityRequest(null);
    if (accountId === null) return;

    const session = { userId: accountId, daily: { requestId: 0 }, weekly: { requestId: 0 } };
    activitySessionRef.current = session;
    const today = nutritionLocalDate();
    void refreshDailyActivity(today);
    void refreshWeeklyActivity(today);
    return () => { activitySessionRef.current = null; };
  }, [accountId, refreshDailyActivity, refreshWeeklyActivity]);

  const mutateActivity = async <Result,>(mutate: () => Promise<Result>): Promise<Result | null> => {
    const session = activitySessionRef.current;
    if (!session || session.userId !== accountId) return null;
    let result: Result;
    try {
      result = await mutate();
    } catch (error: unknown) {
      if (activitySessionRef.current !== session) return null;
      throw error;
    }
    if (activitySessionRef.current !== session) return null;

    // There is no date cache. Refresh active views without switching the user's selection.
    await Promise.all([
      refreshDailyActivity(session.daily.date),
      refreshWeeklyActivity(session.weekly.date),
    ]);
    return activitySessionRef.current === session ? result : null;
  };

  const scopedDailyActivity = dailyActivityRequest?.userId === accountId ? dailyActivityRequest : null;
  const scopedWeeklyActivity = weeklyActivityRequest?.userId === accountId ? weeklyActivityRequest : null;
  const loadedDailyActivity = scopedDailyActivity?.status === 'success' ? scopedDailyActivity : null;
  const loadedWeeklyActivity = scopedWeeklyActivity?.status === 'success' ? scopedWeeklyActivity : null;
  const nutritionSessionRef = useRef<{ userId: string; date?: string } | null>(null);
  const waterIntakeLock = useRef(false);
  const [waterTotalEdit, setWaterTotalEdit] = useState<{
    userId: string; date: string; amountMl: number; revision: number;
    request?: UpdateNutritionWaterTotalInput;
    saving?: boolean; error?: string; needsEdit?: boolean;
  } | null>(null);
  const [waterIntake, setWaterIntake] = useState<{
    userId: string; date: string; pending: CreateNutritionWaterInput;
    saving: boolean; failed: boolean;
  } | null>(null);
  const nutritionRequestIdRef = useRef(0);
  const [nutritionRequest, setNutritionRequest] = useState<NutritionRequestState | null>(null);

  const refreshDailyNutrition = useCallback(async (date?: string): Promise<void> => {
    const session = nutritionSessionRef.current;
    if (!session) return;

    const requestedDate = date ?? getLocalNutritionDate();
    session.date = requestedDate;
    const requestId = ++nutritionRequestIdRef.current;
    const scope = { userId: session.userId, date: requestedDate };
    const isCurrent = () =>
      nutritionSessionRef.current === session && nutritionRequestIdRef.current === requestId;

    setNutritionRequest({ ...scope, status: 'loading' });
    try {
      const data = await nutritionService.getDailyNutrition(requestedDate);
      if (isCurrent()) setNutritionRequest({ ...scope, status: 'success', data });
    } catch (error: unknown) {
      if (!isCurrent()) return;
      if (__DEV__) {
        console.info('[Nutrition] GET daily failed', error instanceof ApiError
          ? { kind: error.kind, status: error.status, hasResponse: error.data !== undefined }
          : { kind: 'unexpected' });
      }
      const message = getNutritionLoadError(error);
      setNutritionRequest({ ...scope, status: 'error', message });
    }
  }, []);

  const ensureDailyNutrition = useCallback((date: string): void => {
    const session = nutritionSessionRef.current;
    if (session && session.date !== date) void refreshDailyNutrition(date);
  }, [refreshDailyNutrition]);

  useLayoutEffect(() => {
    setNutritionRequest(null);
    setWaterIntake(null);
    setWaterTotalEdit(null);
    waterIntakeLock.current = false;
    if (accountId === null) return;
    nutritionSessionRef.current = { userId: accountId };
    void refreshDailyNutrition();
    return () => {
      nutritionSessionRef.current = null;
      nutritionRequestIdRef.current += 1;
    };
  }, [accountId, refreshDailyNutrition]);

  const mutateNutrition = async <Result,>(mutate: (current: () => boolean) => Promise<Result>): Promise<Result | null> => {
    const session = nutritionSessionRef.current;
    if (!session || session.userId !== accountId) return null;

    let result: Result;
    try {
      result = await mutate(() => nutritionSessionRef.current === session);
    } catch (error: unknown) {
      if (nutritionSessionRef.current !== session) return null;
      throw error;
    }
    if (nutritionSessionRef.current !== session) return null;

    // Reload the selected day, including when an edited meal moved to another day.
    await refreshDailyNutrition(session.date);
    return nutritionSessionRef.current === session ? result : null;
  };

  const currentNutritionRequest =
    nutritionRequest?.userId === accountId ? nutritionRequest : null;
  const loadedNutrition = currentNutritionRequest?.status === 'success'
    ? currentNutritionRequest : null;
  const createNutritionWaterLog = (input: CreateNutritionWaterInput) =>
    mutateNutrition(() => nutritionService.createNutritionWaterLog(input));
  const activeAccountIdRef = useRef<string | null>(null);
  const healthProfileRequestIdRef = useRef(0);
  const savingRequestIdRef = useRef<number | null>(null);
  const [remoteProfile, setRemoteProfile] = useState<{
    accountId: string;
    state: RemoteHealthProfileState;
  } | null>(null);

  const refreshHealthProfile = useCallback(async (): Promise<void> => {
    const currentAccountId = activeAccountIdRef.current;
    if (currentAccountId === null || savingRequestIdRef.current !== null) return;

    const requestId = ++healthProfileRequestIdRef.current;
    setRemoteProfile({
      accountId: currentAccountId,
      state: { ...initialRemoteHealthProfile, healthProfileLoading: true },
    });

    try {
      const { data } = await getHealthProfile();
      if (requestId !== healthProfileRequestIdRef.current) return;
      setRemoteProfile({
        accountId: currentAccountId,
        state: {
          ...initialRemoteHealthProfile,
          healthProfile: data.profile,
          hasLoadedHealthProfile: true,
        },
      });
    } catch (error: unknown) {
      if (requestId !== healthProfileRequestIdRef.current) return;
      setRemoteProfile({
        accountId: currentAccountId,
        state: {
          ...initialRemoteHealthProfile,
          healthProfileLoadError: getHealthProfileErrorMessage(error),
        },
      });
    }
  }, []);

  const mutateHealthProfile = useCallback(async (
    mutate: () => Promise<HealthProfileMutationResponse>,
  ): Promise<boolean> => {
    if (!accountId || activeAccountIdRef.current !== accountId ||
      savingRequestIdRef.current !== null) return false;

    // Invalidate any GET that started before this save.
    const requestId = ++healthProfileRequestIdRef.current;
    savingRequestIdRef.current = requestId;
    setRemoteProfile((previous) => ({
      accountId,
      state: {
        ...(previous?.accountId === accountId ? previous.state : initialRemoteHealthProfile),
        healthProfileLoading: false,
        healthProfileSaving: true,
        healthProfileSaveError: null,
      },
    }));

    const isCurrentRequest = () =>
      activeAccountIdRef.current === accountId &&
      healthProfileRequestIdRef.current === requestId;

    try {
      const { data } = await mutate();
      if (!isCurrentRequest()) return false;
      setRemoteProfile({
        accountId,
        state: {
          ...initialRemoteHealthProfile,
          healthProfile: data.profile,
          hasLoadedHealthProfile: true,
        },
      });
      return true;
    } catch (error: unknown) {
      if (isCurrentRequest()) {
        setRemoteProfile((previous) => previous?.accountId === accountId ? {
          accountId,
          state: {
            ...previous.state,
            healthProfileSaving: false,
            healthProfileSaveError: error instanceof ApiError && error.status === 400
              ? 'Dữ liệu hồ sơ không hợp lệ. Vui lòng kiểm tra các trường và thử lại.'
              : 'Không thể lưu hồ sơ sức khỏe. Vui lòng thử lại.',
          },
        } : previous);
      }
      return false;
    } finally {
      if (savingRequestIdRef.current === requestId) savingRequestIdRef.current = null;
    }
  }, [accountId]);

  const saveHealthProfile = (input: HealthProfileInput): Promise<boolean> =>
    mutateHealthProfile(() => putHealthProfile(input));

  const updateHealthProfile = (input: HealthProfilePatchInput): Promise<boolean> => {
    if (!accountId || remoteProfile?.accountId !== accountId ||
      !remoteProfile.state.healthProfile) return Promise.resolve(false);
    return mutateHealthProfile(() => patchHealthProfile(input));
  };

  useLayoutEffect(() => {
    activeAccountIdRef.current = accountId;
    if (accountId === null) {
      setRemoteProfile(null);
    } else {
      void refreshHealthProfile();
    }

    return () => {
      activeAccountIdRef.current = null;
      healthProfileRequestIdRef.current += 1;
      savingRequestIdRef.current = null;
    };
  }, [accountId, refreshHealthProfile]);

  const remoteProfileState =
    remoteProfile?.accountId === accountId ? remoteProfile.state : initialRemoteHealthProfile;
  const accountProfile =
    accountId !== null && remoteProfileState.hasLoadedHealthProfile
      ? remoteProfileState.healthProfile
      : null;

  const waterDraft = waterIntake?.userId === accountId ? waterIntake : null;
  const totalDraft = waterTotalEdit?.userId === accountId ? waterTotalEdit : null;
  const selectWaterTotal = (date: string, amountMl: number) => {
    if (!accountId || !accountProfile || loadedNutrition?.date !== date ||
      waterIntakeLock.current || !Number.isSafeInteger(amountMl)) return;
    const revision = loadedNutrition.data.waterRevision;
    setWaterTotalEdit({
      userId: accountId, date, revision,
      amountMl: Math.max(0, Math.min(accountProfile.dailyWaterTargetMl, amountMl)),
    });
  };

  const saveWaterTotal = async (date: string): Promise<void> => {
    const session = nutritionSessionRef.current;
    if (!session || session.userId !== accountId || !accountProfile ||
      loadedNutrition?.date !== date || totalDraft?.date !== date || totalDraft.needsEdit ||
      waterDraft?.pending || waterIntakeLock.current) return;

    const amountMl = Math.min(totalDraft.amountMl, accountProfile.dailyWaterTargetMl);
    const request = totalDraft.request?.waterConsumedMl === amountMl ? totalDraft.request : {
      date, ...nutritionEventTime(date), waterConsumedMl: amountMl,
      expectedRevision: totalDraft.revision,
      clientRequestId: `water-total-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    };
    const edit = { ...totalDraft, amountMl, request };
    waterIntakeLock.current = true;
    setWaterTotalEdit({ ...edit, saving: true, error: undefined });
    try {
      const saved = await mutateNutrition(() => nutritionService.updateNutritionWaterTotal(request));
      if (saved && nutritionSessionRef.current === session) setWaterTotalEdit(null);
    } catch (error: unknown) {
      if (nutritionSessionRef.current !== session) return;
      if (error instanceof ApiError && error.status === 409) {
        setWaterTotalEdit({ ...edit, saving: false, needsEdit: true,
          error: 'Nhật ký đã thay đổi. Kéo lại thanh để chọn tổng mới.' });
        await refreshDailyNutrition(session.date);
      } else {
        setWaterTotalEdit({ ...edit, saving: false, error: 'Không thể lưu. Vui lòng thử lại.' });
      }
    } finally {
      if (nutritionSessionRef.current === session) waterIntakeLock.current = false;
    }
  };
  const recordWaterIntake = async (date: string): Promise<void> => {
    const session = nutritionSessionRef.current;
    if (!session || session.userId !== accountId || !accountProfile ||
      loadedNutrition?.date !== date || waterIntakeLock.current ||
      (waterDraft?.pending && waterDraft.date !== date)) return;
    const draft = {
      userId: session.userId, date,
      pending: waterDraft?.pending ?? {
        ...nutritionEventTime(date),
        amountMl: 250,
        clientRequestId: `water-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      },
    };
    waterIntakeLock.current = true;
    setWaterIntake({ ...draft, saving: true, failed: false });
    try {
      const saved = await createNutritionWaterLog(draft.pending);
      if (saved && nutritionSessionRef.current === session) {
        setWaterIntake(null);
        setWaterTotalEdit(null);
      }
    } catch {
      if (nutritionSessionRef.current === session) {
        setWaterIntake({ ...draft, saving: false, failed: true });
      }
    } finally {
      if (nutritionSessionRef.current === session) waterIntakeLock.current = false;
    }
  };

  const effectiveNutrition = useMemo(() => accountProfile ? {
    ...nutrition,
    targetCalories: accountProfile.dailyCalorieTarget,
    waterTargetMl: accountProfile.dailyWaterTargetMl,
  } : nutrition, [accountProfile, nutrition]);

  const today = nutritionLocalDate();
  const effectiveActivity = useMemo<DailyActivity>(() => {
    if (status !== 'authenticated') return activity;
    // Legacy screens represent today; historical selections belong to activityDaily/activityWeekly.
    const daily = loadedDailyActivity?.date === today ? loadedDailyActivity.data : null;
    const weekly = loadedWeeklyActivity?.date === today ? loadedWeeklyActivity.data : null;
    return {
      date: today,
      steps: daily?.summary.steps ?? 0,
      stepTarget: accountProfile?.dailyStepTarget ?? 0,
      activeMinutes: daily?.summary.totalDurationMinutes ?? 0,
      activeTargetMinutes: 0,
      distanceKm: daily?.summary.totalDistanceKm ?? 0,
      caloriesBurned: daily?.summary.caloriesBurned ?? 0,
      calorieTarget: 0,
      workouts: daily?.records.map((record) => ({
        id: record.id,
        title: record.title,
        category: record.category,
        durationMinutes: record.durationMinutes,
        caloriesBurned: record.caloriesBurned,
        distanceKm: record.distanceKm,
        heartRateAvg: record.heartRateAvg,
        time: displayTime(record.startedAt, record.timeZone),
        icon: record.category === 'cardio' ? 'walk-outline'
          : record.category === 'strength' ? 'barbell-outline' : 'fitness-outline',
      })) ?? [],
      weeklySteps: weekly?.days.map((entry) => ({
        date: entry.localDate,
        dayName: new Date(`${entry.localDate}T00:00:00.000Z`).toLocaleDateString('vi-VN', {
          weekday: 'short', timeZone: 'UTC',
        }),
        steps: entry.steps,
        isToday: entry.localDate === today,
      })) ?? [],
    };
  }, [status, activity, loadedDailyActivity, loadedWeeklyActivity, accountProfile?.dailyStepTarget, today]);

  const resetHealthData = useCallback((): void => {
    sessionVersionRef.current += 1;
    setHealthProfile(createInitialHealthProfile());
    setNutrition(mockDailyNutrition);
    setActivity(mockDailyActivity);
    setSleep(mockDailySleep);
    setChatMessages(mockChatMessages);
    setIsAiTyping(false);
  }, []);

  const sessionKey =
    status === 'authenticated' && authUser
      ? `account:${authUser.id}`
      : status === 'guest'
        ? 'guest'
        : status === 'unauthenticated'
          ? 'unauthenticated'
          : null;

  useLayoutEffect(() => {
    if (sessionKey && previousSessionKeyRef.current !== sessionKey) {
      resetHealthData();
      previousSessionKeyRef.current = sessionKey;
    }
  }, [resetHealthData, sessionKey]);

  const user = useMemo<UserProfile | null>(() => {
    if (status === 'authenticated') {
      if (!authUser || !accountProfile) return null;
      return {
        id: authUser.id,
        name: authUser.name,
        email: authUser.email,
        joinDate: authUser.createdAt ?? mockUser.joinDate,
        avatar: mockUser.avatar,
        streakDays: mockUser.streakDays,
        age: accountProfile.age,
        gender: accountProfile.gender,
        heightCm: accountProfile.heightCm,
        weightKg: accountProfile.weightKg,
        targetWeightKg: accountProfile.targetWeightKg,
        activityLevel: accountProfile.activityLevel,
        healthGoal: accountProfile.healthGoal,
        dailyWaterTargetMl: accountProfile.dailyWaterTargetMl,
        dailyStepTarget: accountProfile.dailyStepTarget,
        bmi: accountProfile.bmi,
        tdee: accountProfile.tdee,
        dailyCalorieTarget: accountProfile.dailyCalorieTarget,
      };
    }

    return {
      ...healthProfile,
      id: '',
      name: status === 'guest' ? 'Khách' : '',
      email: '',
    };
  }, [accountProfile, authUser, healthProfile, status]);

  // Thêm hoặc bớt lượng nước uống
  const addWater = (ml: number) => {
    setNutrition((prev) => ({
      ...prev,
      waterConsumedMl: Math.max(0, Math.min(prev.waterConsumedMl + ml, 5000)),
    }));
  };

  // Đặt trực tiếp lượng nước uống từ slider
  const setWaterConsumed = (ml: number) => {
    setNutrition((prev) => ({
      ...prev,
      waterConsumedMl: Math.max(0, Math.min(Math.round(ml), 5000)),
    }));
  };

  // Đánh dấu hoàn thành bữa ăn
  const toggleMealCompleted = (mealId: string) => {
    setNutrition((prev) => {
      const updatedMeals = prev.meals.map((meal) => {
        if (meal.id === mealId) {
          return { ...meal, completed: !meal.completed };
        }
        return meal;
      });

      const newConsumed = updatedMeals
        .filter((m) => m.completed)
        .reduce((sum, m) => sum + m.totalCalories, 0);
      const newProtein = updatedMeals
        .filter((m) => m.completed)
        .reduce((sum, m) => sum + m.totalProteinG, 0);
      const newCarbs = updatedMeals
        .filter((m) => m.completed)
        .reduce((sum, m) => sum + m.totalCarbsG, 0);
      const newFat = updatedMeals
        .filter((m) => m.completed)
        .reduce((sum, m) => sum + m.totalFatG, 0);

      return {
        ...prev,
        meals: updatedMeals,
        consumedCalories: newConsumed,
        proteinCurrentG: newProtein,
        carbsCurrentG: newCarbs,
        fatCurrentG: newFat,
      };
    });
  };

  // Thêm món ăn mới vào bữa ăn từ thư viện
  const addFoodToMeal = (mealType: MealType, food: FoodItem, servingMultiplier: number) => {
    const adjustedFood: FoodItem = {
      ...food,
      id: `food_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      calories: Math.round(food.calories * servingMultiplier),
      proteinG: Math.round(food.proteinG * servingMultiplier * 10) / 10,
      carbsG: Math.round(food.carbsG * servingMultiplier * 10) / 10,
      fatG: Math.round(food.fatG * servingMultiplier * 10) / 10,
      servingSize: servingMultiplier === 1 ? food.servingSize : `${servingMultiplier}x (${food.servingSize})`,
    };

    setNutrition((prev) => {
      const updatedMeals = prev.meals.map((meal) => {
        if (meal.type === mealType) {
          const newItems = [...meal.items, adjustedFood];
          const newTotalCal = newItems.reduce((s, i) => s + i.calories, 0);
          const newProtein = newItems.reduce((s, i) => s + i.proteinG, 0);
          const newCarbs = newItems.reduce((s, i) => s + i.carbsG, 0);
          const newFat = newItems.reduce((s, i) => s + i.fatG, 0);

          return {
            ...meal,
            items: newItems,
            totalCalories: newTotalCal,
            totalProteinG: newProtein,
            totalCarbsG: newCarbs,
            totalFatG: newFat,
            completed: true, // Tự động đánh dấu đã ăn khi thêm món mới
          };
        }
        return meal;
      });

      const newConsumed = updatedMeals
        .filter((m) => m.completed)
        .reduce((sum, m) => sum + m.totalCalories, 0);
      const newProtein = updatedMeals
        .filter((m) => m.completed)
        .reduce((sum, m) => sum + m.totalProteinG, 0);
      const newCarbs = updatedMeals
        .filter((m) => m.completed)
        .reduce((sum, m) => sum + m.totalCarbsG, 0);
      const newFat = updatedMeals
        .filter((m) => m.completed)
        .reduce((sum, m) => sum + m.totalFatG, 0);

      return {
        ...prev,
        meals: updatedMeals,
        consumedCalories: newConsumed,
        proteinCurrentG: newProtein,
        carbsCurrentG: newCarbs,
        fatCurrentG: newFat,
      };
    });
  };

  // Ghi nhận buổi tập thể thao mới
  const recordWorkout = (
    category: WorkoutCategory,
    title: string,
    durationMinutes: number,
    caloriesBurned: number,
    distanceKm?: number,
  ) => {
    if (status !== 'guest') return;
    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

    const newWorkout: WorkoutRecord = {
      id: `wo_${Date.now()}`,
      category,
      title,
      durationMinutes,
      caloriesBurned,
      ...(distanceKm === undefined ? {} : { distanceKm }),
      time: timeStr,
      icon: category === 'cardio' ? 'walk-outline' : category === 'strength' ? 'barbell-outline' : 'fitness-outline',
    };

    setActivity((prev) => ({
      ...prev,
      activeMinutes: prev.activeMinutes + durationMinutes,
      caloriesBurned: prev.caloriesBurned + caloriesBurned,
      distanceKm: prev.distanceKm + (distanceKm ?? 0),
      workouts: [newWorkout, ...prev.workouts],
    }));

    // Cập nhật burned calories sang bảng dinh dưỡng
    setNutrition((prev) => ({
      ...prev,
      burnedCalories: prev.burnedCalories + caloriesBurned,
    }));
  };

  // Ghi nhận nhật ký giấc ngủ mới
  const recordSleep = (
    bedtime: string,
    wakeTime: string,
    durationMinutes: number,
    quality: SleepQuality,
    notes?: string
  ) => {
    const newRecord: SleepRecord = {
      id: `slp_${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      bedtime,
      wakeTime,
      durationMinutes,
      deepSleepMinutes: Math.round(durationMinutes * 0.25),
      lightSleepMinutes: Math.round(durationMinutes * 0.55),
      remMinutes: Math.round(durationMinutes * 0.2),
      quality,
      notes,
    };

    const hours = Math.round((durationMinutes / 60) * 10) / 10;

    setSleep((prev) => ({
      ...prev,
      bedtime,
      wakeTime,
      durationMinutes,
      quality,
      records: [newRecord, ...prev.records],
      weeklySleep: prev.weeklySleep.map((item) =>
        item.isToday ? { ...item, hours, quality } : item
      ),
    }));
  };

  // Gửi tin nhắn đến AI Chatbot
  const sendChatMessage = async (text: string) => {
    if (!text.trim()) return;
    const sessionVersion = sessionVersionRef.current;

    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

    const newUserMessage: ChatMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text: text.trim(),
      timestamp: timeStr,
    };

    setChatMessages((prev) => [...prev, newUserMessage]);
    setIsAiTyping(true);

    try {
      const aiReply = await generateAiHealthResponse(text);
      if (sessionVersion === sessionVersionRef.current) {
        setChatMessages((prev) => [...prev, aiReply]);
      }
    } finally {
      if (sessionVersion === sessionVersionRef.current) {
        setIsAiTyping(false);
      }
    }
  };

  const updateUserGoal = (goal: UserProfile['healthGoal']) => {
    setHealthProfile((prev) => ({ ...prev, healthGoal: goal }));
  };

  const updateUserProfile = (data: Partial<HealthProfile>) => {
    setHealthProfile((prev) => {
      const updated = { ...prev, ...data };
      const heightM = (updated.heightCm || 170) / 100;
      const bmi =
        Math.round(((updated.weightKg || 65) / (heightM * heightM)) * 10) / 10;
      let bmr =
        10 * updated.weightKg + 6.25 * updated.heightCm - 5 * updated.age;
      bmr = updated.gender === 'female' ? bmr - 161 : bmr + 5;
      const factorMap = {
        sedentary: 1.2,
        light: 1.375,
        moderate: 1.55,
        very_active: 1.725,
      };
      const tdee = Math.round(bmr * factorMap[updated.activityLevel]);

      return {
        ...updated,
        bmi,
        tdee,
        dailyCalorieTarget:
          updated.healthGoal === 'weight_loss' ? tdee - 400 : tdee,
      };
    });
  };

  return (
    <HealthContext.Provider
      value={{
        activityDaily: loadedDailyActivity?.data ?? null,
        activityWeekly: loadedWeeklyActivity?.data ?? null,
        activityLoading: scopedDailyActivity?.status === 'loading',
        activityError: scopedDailyActivity?.status === 'error' ? scopedDailyActivity.message : null,
        activityHasLoaded: loadedDailyActivity !== null,
        activityLoadedDate: loadedDailyActivity?.date ?? null,
        activityLoadedUserId: loadedDailyActivity?.userId ?? null,
        activityWeeklyLoading: scopedWeeklyActivity?.status === 'loading',
        activityWeeklyError: scopedWeeklyActivity?.status === 'error' ? scopedWeeklyActivity.message : null,
        activityWeeklyLoadedDate: loadedWeeklyActivity?.date ?? null,
        activityWeeklyLoadedUserId: loadedWeeklyActivity?.userId ?? null,
        refreshDailyActivity,
        refreshWeeklyActivity,
        createActivityRecord: (input) => mutateActivity(() => activityService.createActivityRecord(input)),
        updateActivityRecord: (id, input) => mutateActivity(() => activityService.patchActivityRecord(id, input)),
        deleteActivityRecord: (id) => mutateActivity(() => activityService.deleteActivityRecord(id)),
        updateDailySteps: (input) => mutateActivity(() => activityService.updateDailySteps(input)),
        waterIntakeDate: waterDraft?.date ?? null,
        pendingWaterIntake: waterDraft?.pending ?? null,
        waterIntakeSaving: waterDraft?.saving ?? false,
        waterIntakeError: waterDraft?.failed ?? false,
        recordWaterIntake,
        waterTotalDraft: totalDraft && !totalDraft.needsEdit ? totalDraft : null,
        waterTotalSaving: totalDraft?.saving ?? false,
        waterTotalError: totalDraft?.error ? { date: totalDraft.date, message: totalDraft.error } : null,
        selectWaterTotal,
        saveWaterTotal,
        nutritionDaily: loadedNutrition?.data ?? null,
        nutritionLoading: currentNutritionRequest?.status === 'loading',
        nutritionError: currentNutritionRequest?.status === 'error' ? currentNutritionRequest.message : null,
        nutritionHasLoaded: loadedNutrition !== null,
        nutritionLoadedDate: loadedNutrition?.date ?? null,
        nutritionRequestedDate: currentNutritionRequest?.date ?? null,
        nutritionLoadedUserId: loadedNutrition?.userId ?? null,
        refreshDailyNutrition,
        ensureDailyNutrition,
        createNutritionMeal: (input) => mutateNutrition((current) => nutritionService.createNutritionMeal(input, current)),
        updateNutritionMeal: (mealId, input) =>
          mutateNutrition((current) => nutritionService.patchNutritionMeal(mealId, input, current)),
        deleteNutritionMeal: (mealId) => mutateNutrition((current) => nutritionService.deleteNutritionMeal(mealId, current)),
        createNutritionWaterLog,
        deleteNutritionWaterLog: async (waterId) => {
          const session = nutritionSessionRef.current;
          if (!session || session.userId !== accountId || waterIntakeLock.current) return null;
          waterIntakeLock.current = true;
          try {
            const result = await mutateNutrition(() => nutritionService.deleteNutritionWaterLog(waterId));
            if (result && nutritionSessionRef.current === session) {
              setWaterIntake((draft) => draft?.pending ? draft : null);
              setWaterTotalEdit(null);
            }
            return result;
          } finally {
            if (nutritionSessionRef.current === session) waterIntakeLock.current = false;
          }
        },
        ...remoteProfileState,
        refreshHealthProfile,
        saveHealthProfile,
        updateHealthProfile,
        user,
        nutrition: effectiveNutrition,
        activity: effectiveActivity,
        sleep,
        ...sleepJournal,
        chatMessages,
        isAiTyping,
        addWater,
        setWaterConsumed,
        toggleMealCompleted,
        addFoodToMeal,
        recordWorkout,
        recordSleep,
        sendChatMessage,
        updateUserGoal,
        updateUserProfile,
        resetHealthData,
      }}>
      {children}
    </HealthContext.Provider>
  );
};

export const useHealth = (): HealthContextType => {
  const context = useContext(HealthContext);
  if (!context) {
    throw new Error('useHealth must be used within a HealthProvider');
  }
  return context;
};
