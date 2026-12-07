import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { mockUser } from '@/data/mockUser';
import { ApiError } from '@/services/apiClient';
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  restoreSession,
  updateCurrentUserName,
} from '@/services/auth.service';
import { TokenStorageError } from '@/services/tokenStorage';
import type { AuthUser, LoginInput, RegisterInput } from '@/types/auth';
import type { ActivityLevel, Gender, HealthGoal, UserProfile } from '@/types/user';

export type AuthStatus =
  | 'initializing'
  | 'authenticated'
  | 'unauthenticated'
  | 'guest'
  | 'error';

interface AuthenticationState {
  status: AuthStatus;
  user: AuthUser | null;
  authError: string | null;
}

export interface OnboardingData {
  name: string;
  age: number;
  gender: Gender;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  activityLevel: ActivityLevel;
  healthGoal: HealthGoal;
  bedtime: string;
  wakeTime: string;
  dailyWaterTargetMl: number;
}

interface AuthContextType {
  status: AuthStatus;
  authUser: AuthUser | null;
  isAuthenticated: boolean;
  isGuest: boolean;
  isLoading: boolean;
  authError: string | null;
  loginWithApi: (input: LoginInput) => Promise<AuthUser>;
  registerWithApi: (input: RegisterInput) => Promise<AuthUser>;
  retryRestoreSession: () => Promise<void>;
  refreshCurrentUser: () => Promise<AuthUser | null>;
  updateAccountName: (name: string) => Promise<boolean>;
  continueAsGuest: () => Promise<void>;

  // Legacy UI contract. Health-profile screens still consume this shape.
  user: UserProfile;
  rememberMe: boolean;
  setRememberMe: (value: boolean) => void;
  login: (
    email: string,
    password: string,
  ) => Promise<{ success: boolean; error?: string }>;
  register: (
    name: string,
    email: string,
    password: string,
  ) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateUserProfile: (data: Partial<UserProfile>) => void;
  onboardingData: OnboardingData;
  updateOnboardingData: (data: Partial<OnboardingData>) => void;
  completeOnboarding: () => void;
}

const initialOnboardingData: OnboardingData = {
  name: 'Nguyễn Minh Tuấn',
  age: 26,
  gender: 'male',
  heightCm: 175,
  weightKg: 68.5,
  targetWeightKg: 65,
  activityLevel: 'moderate',
  healthGoal: 'weight_loss',
  bedtime: '23:00',
  wakeTime: '06:30',
  dailyWaterTargetMl: 2500,
};

const initialAuthState: AuthenticationState = {
  status: 'initializing',
  user: null,
  authError: null,
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const getSafeAuthErrorMessage = (error: unknown): string => {
  if (error instanceof TokenStorageError) {
    return 'Unable to access secure session storage.';
  }

  if (error instanceof ApiError) {
    if (error.kind === 'network') {
      return 'Unable to connect to the server. Please check your network connection.';
    }

    if (error.kind === 'invalid-response') {
      return 'The server returned an invalid authentication response.';
    }

    switch (error.status) {
      case 400:
        return 'Please check the submitted information.';
      case 401:
        return 'Invalid email or password.';
      case 409:
        return 'An account with this email already exists.';
      case 429:
        return 'Too many attempts. Please try again later.';
      default:
        return 'The authentication service is temporarily unavailable.';
    }
  }

  return 'An unexpected authentication error occurred.';
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [authState, setAuthState] = useState<AuthenticationState>(initialAuthState);
  const [rememberMe, setRememberMe] = useState(true);
  const [legacyUserProfile, setLegacyUserProfile] = useState<UserProfile>(mockUser);
  const [onboardingData, setOnboardingData] =
    useState<OnboardingData>(initialOnboardingData);

  const isMountedRef = useRef(false);
  const hasRestoredSessionRef = useRef(false);
  const authOperationIdRef = useRef(0);

  const syncLegacyProfile = useCallback((user: AuthUser): void => {
    setLegacyUserProfile({
      ...mockUser,
      id: user.id,
      name: user.name,
      email: user.email,
      joinDate: user.createdAt ?? mockUser.joinDate,
    });
    setOnboardingData({
      ...initialOnboardingData,
      name: user.name,
    });
  }, []);

  const legacyUser = useMemo<UserProfile>(() => {
    if (authState.status === 'authenticated' && authState.user) {
      return {
        ...legacyUserProfile,
        id: authState.user.id,
        name: authState.user.name,
        email: authState.user.email,
        joinDate: authState.user.createdAt ?? legacyUserProfile.joinDate,
      };
    }

    return {
      ...legacyUserProfile,
      id: '',
      name: authState.status === 'guest' ? 'Khách' : '',
      email: '',
    };
  }, [authState.status, authState.user, legacyUserProfile]);

  const performSessionRestore = useCallback(async (): Promise<void> => {
    const operationId = ++authOperationIdRef.current;

    if (isMountedRef.current) {
      setAuthState({ status: 'initializing', user: null, authError: null });
    }

    try {
      const session = await restoreSession();

      if (!isMountedRef.current || operationId !== authOperationIdRef.current) {
        return;
      }

      if (!session) {
        setAuthState({ status: 'unauthenticated', user: null, authError: null });
        return;
      }

      syncLegacyProfile(session.user);
      setAuthState({
        status: 'authenticated',
        user: session.user,
        authError: null,
      });
    } catch (error: unknown) {
      if (!isMountedRef.current || operationId !== authOperationIdRef.current) {
        return;
      }

      setAuthState({
        status: 'error',
        user: null,
        authError: getSafeAuthErrorMessage(error),
      });
    }
  }, [syncLegacyProfile]);

  useEffect(() => {
    isMountedRef.current = true;

    if (!hasRestoredSessionRef.current) {
      hasRestoredSessionRef.current = true;
      void performSessionRestore();
    }

    return () => {
      isMountedRef.current = false;
    };
  }, [performSessionRestore]);

  const retryRestoreSession = useCallback(async (): Promise<void> => {
    await performSessionRestore();
  }, [performSessionRestore]);

  const refreshCurrentUser = useCallback(async (): Promise<AuthUser | null> => {
    const operationId = ++authOperationIdRef.current;

    try {
      const currentUser = await getCurrentUser();

      if (!isMountedRef.current || operationId !== authOperationIdRef.current) {
        return currentUser;
      }

      if (!currentUser) {
        setAuthState({ status: 'unauthenticated', user: null, authError: null });
        return null;
      }

      syncLegacyProfile(currentUser);
      setAuthState({
        status: 'authenticated',
        user: currentUser,
        authError: null,
      });
      return currentUser;
    } catch (error: unknown) {
      if (isMountedRef.current && operationId === authOperationIdRef.current) {
        setAuthState({
          status: 'error',
          user: null,
          authError: getSafeAuthErrorMessage(error),
        });
      }

      throw error;
    }
  }, [syncLegacyProfile]);

  const loginWithApi = useCallback(
    async (input: LoginInput): Promise<AuthUser> => {
      const operationId = ++authOperationIdRef.current;
      setAuthState((currentState) => ({ ...currentState, authError: null }));

      try {
        const session = await loginUser(input);

        if (isMountedRef.current && operationId === authOperationIdRef.current) {
          syncLegacyProfile(session.user);
          setAuthState({
            status: 'authenticated',
            user: session.user,
            authError: null,
          });
        }

        return session.user;
      } catch (error: unknown) {
        if (isMountedRef.current && operationId === authOperationIdRef.current) {
          setAuthState({
            status: 'unauthenticated',
            user: null,
            authError: getSafeAuthErrorMessage(error),
          });
        }

        throw error;
      }
    },
    [syncLegacyProfile],
  );

  const registerWithApi = useCallback(
    async (input: RegisterInput): Promise<AuthUser> => {
      const operationId = ++authOperationIdRef.current;
      setAuthState((currentState) => ({ ...currentState, authError: null }));

      try {
        const session = await registerUser(input);

        if (isMountedRef.current && operationId === authOperationIdRef.current) {
          syncLegacyProfile(session.user);
          setAuthState({
            status: 'authenticated',
            user: session.user,
            authError: null,
          });
        }

        return session.user;
      } catch (error: unknown) {
        if (isMountedRef.current && operationId === authOperationIdRef.current) {
          setAuthState({
            status: 'unauthenticated',
            user: null,
            authError: getSafeAuthErrorMessage(error),
          });
        }

        throw error;
      }
    },
    [syncLegacyProfile],
  );

  const updateAccountName = useCallback(async (name: string): Promise<boolean> => {
    const accountId = authState.user?.id;
    if (authState.status !== 'authenticated' || !accountId || !isMountedRef.current) {
      return false;
    }

    const operationId = authOperationIdRef.current;
    const user = await updateCurrentUserName(name);
    if (!isMountedRef.current || operationId !== authOperationIdRef.current ||
      user.id !== accountId) {
      return false;
    }

    setAuthState((current) =>
      current.status === 'authenticated' && current.user?.id === accountId
        ? { ...current, user: { ...current.user, name: user.name } }
        : current,
    );
    return true;
  }, [authState.status, authState.user?.id]);

  const continueAsGuest = useCallback(async (): Promise<void> => {
    authOperationIdRef.current += 1;
    await logoutUser();

    if (!isMountedRef.current) return;

    setLegacyUserProfile(mockUser);
    setOnboardingData(initialOnboardingData);
    setAuthState({ status: 'guest', user: null, authError: null });
  }, []);

  // Compatibility functions used by the current mock Login/Register screens.
  // They enter guest mode and never create or persist a fake authenticated session.
  const login = async (
    email: string,
    _password: string,
  ): Promise<{ success: boolean; error?: string }> => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    setLegacyUserProfile((currentProfile) => ({
      ...currentProfile,
      email: email.trim().toLowerCase(),
    }));
    await continueAsGuest();
    return { success: true };
  };

  const register = async (
    name: string,
    email: string,
    _password: string,
  ): Promise<{ success: boolean; error?: string }> => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const normalizedName = name.trim();

    setLegacyUserProfile((currentProfile) => ({
      ...currentProfile,
      name: normalizedName,
      email: email.trim().toLowerCase(),
    }));
    setOnboardingData((currentData) => ({
      ...currentData,
      name: normalizedName,
    }));
    await continueAsGuest();
    return { success: true };
  };

  const logout = useCallback(async (): Promise<void> => {
    authOperationIdRef.current += 1;
    setAuthState((currentState) => ({ ...currentState, authError: null }));

    try {
      await logoutUser();

      if (isMountedRef.current) {
        setLegacyUserProfile(mockUser);
        setOnboardingData(initialOnboardingData);
        setAuthState({
          status: 'unauthenticated',
          user: null,
          authError: null,
        });
      }
    } catch (error: unknown) {
      if (isMountedRef.current) {
        setAuthState((currentState) => ({
          ...currentState,
          authError: getSafeAuthErrorMessage(error),
        }));
      }

      throw error;
    }
  }, []);

  const updateUserProfile = (data: Partial<UserProfile>): void => {
    setLegacyUserProfile((currentProfile) => {
      const updated = { ...currentProfile, ...data };
      const heightM = (updated.heightCm || 170) / 100;
      const bmi =
        Math.round(((updated.weightKg || 65) / (heightM * heightM)) * 10) / 10;
      let bmr =
        10 * updated.weightKg + 6.25 * updated.heightCm - 5 * updated.age;
      bmr = updated.gender === 'female' ? bmr - 161 : bmr + 5;
      const factorMap: Record<ActivityLevel, number> = {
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
        dailyCalorieTarget: updated.healthGoal === 'weight_loss' ? tdee - 400 : tdee,
      };
    });
  };

  const updateOnboardingData = (data: Partial<OnboardingData>): void => {
    setOnboardingData((currentData) => ({ ...currentData, ...data }));
  };

  const completeOnboarding = (): void => {
    const heightM = onboardingData.heightCm / 100;
    const bmi =
      Math.round((onboardingData.weightKg / (heightM * heightM)) * 10) / 10;
    let bmr =
      10 * onboardingData.weightKg +
      6.25 * onboardingData.heightCm -
      5 * onboardingData.age;
    bmr = onboardingData.gender === 'female' ? bmr - 161 : bmr + 5;
    const factorMap: Record<ActivityLevel, number> = {
      sedentary: 1.2,
      light: 1.375,
      moderate: 1.55,
      very_active: 1.725,
    };
    const tdee = Math.round(bmr * factorMap[onboardingData.activityLevel]);

    setLegacyUserProfile((currentProfile) => ({
      ...currentProfile,
      name: onboardingData.name,
      age: onboardingData.age,
      gender: onboardingData.gender,
      heightCm: onboardingData.heightCm,
      weightKg: onboardingData.weightKg,
      targetWeightKg: onboardingData.targetWeightKg,
      activityLevel: onboardingData.activityLevel,
      healthGoal: onboardingData.healthGoal,
      bmi,
      tdee,
      dailyCalorieTarget:
        onboardingData.healthGoal === 'weight_loss' ? tdee - 400 : tdee,
      dailyWaterTargetMl: onboardingData.dailyWaterTargetMl,
    }));
  };

  return (
    <AuthContext.Provider
      value={{
        status: authState.status,
        authUser: authState.user,
        isAuthenticated: authState.status === 'authenticated',
        isGuest: authState.status === 'guest',
        isLoading: authState.status === 'initializing',
        authError: authState.authError,
        loginWithApi,
        registerWithApi,
        retryRestoreSession,
        refreshCurrentUser,
        updateAccountName,
        continueAsGuest,
        user: legacyUser,
        rememberMe,
        setRememberMe,
        login,
        register,
        logout,
        updateUserProfile,
        onboardingData,
        updateOnboardingData,
        completeOnboarding,
      }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
};
