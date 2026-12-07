import { ApiError, apiClient } from '@/services/apiClient';
import { deleteToken, getToken, saveToken } from '@/services/tokenStorage';
import type {
  AuthApiResponse,
  AuthSession,
  AuthUser,
  LoginInput,
  RegisterInput,
} from '@/types/auth';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const invalidResponse = (): ApiError =>
  new ApiError('The authentication API returned an invalid response', 'invalid-response');

const parseAuthUser = (value: unknown): AuthUser => {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    value.id.length === 0 ||
    typeof value.name !== 'string' ||
    value.name.length === 0 ||
    typeof value.email !== 'string' ||
    value.email.length === 0 ||
    (value.createdAt !== undefined && typeof value.createdAt !== 'string')
  ) {
    throw invalidResponse();
  }

  const user: AuthUser = {
    id: value.id,
    name: value.name,
    email: value.email,
  };

  if (typeof value.createdAt === 'string') {
    user.createdAt = value.createdAt;
  }

  return user;
};

const parseAuthResponse = (value: unknown): AuthApiResponse => {
  if (
    !isRecord(value) ||
    value.success !== true ||
    typeof value.message !== 'string' ||
    !isRecord(value.data) ||
    typeof value.data.token !== 'string' ||
    value.data.token.length === 0
  ) {
    throw invalidResponse();
  }

  return {
    success: true,
    message: value.message,
    data: {
      user: parseAuthUser(value.data.user),
      token: value.data.token,
    },
  };
};

const parseCurrentUserResponse = (value: unknown): AuthUser => {
  if (
    !isRecord(value) ||
    value.success !== true ||
    !isRecord(value.data)
  ) {
    throw invalidResponse();
  }

  return parseAuthUser(value.data.user);
};

const isUnauthorizedError = (error: unknown): error is ApiError =>
  error instanceof ApiError && error.kind === 'http' && error.status === 401;

const fetchCurrentUser = async (token: string): Promise<AuthUser> => {
  const response = await apiClient.get<unknown>('/auth/me', { token });
  return parseCurrentUserResponse(response);
};

export const registerUser = async (input: RegisterInput): Promise<AuthSession> => {
  const response = await apiClient.post<unknown>('/auth/register', {
    body: {
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      password: input.password,
    },
  });
  const authResponse = parseAuthResponse(response);

  await saveToken(authResponse.data.token);
  return authResponse.data;
};

export const loginUser = async (input: LoginInput): Promise<AuthSession> => {
  const response = await apiClient.post<unknown>('/auth/login', {
    body: {
      email: input.email.trim().toLowerCase(),
      password: input.password,
    },
  });
  const authResponse = parseAuthResponse(response);

  await saveToken(authResponse.data.token);
  return authResponse.data;
};

export const restoreSession = async (): Promise<AuthSession | null> => {
  const token = await getToken();

  if (!token) {
    return null;
  }

  try {
    const user = await fetchCurrentUser(token);
    return { user, token };
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) {
      await deleteToken();
      return null;
    }

    throw error;
  }
};

export const getCurrentUser = async (): Promise<AuthUser | null> => {
  const token = await getToken();

  if (!token) {
    return null;
  }

  try {
    return await fetchCurrentUser(token);
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) {
      await deleteToken();
      return null;
    }

    throw error;
  }
};

export const updateCurrentUserName = async (name: string): Promise<AuthUser> => {
  const token = await getToken();
  if (!token?.trim()) {
    throw new ApiError('Sign in to update your account name', 'http', { status: 401 });
  }

  const response = await apiClient.patch<unknown>('/auth/me', {
    token,
    body: { name: name.trim() },
  });
  if (!isRecord(response) || typeof response.message !== 'string') {
    throw invalidResponse();
  }
  const user = parseCurrentUserResponse(response);
  const timestamp = typeof user.createdAt === 'string' ? Date.parse(user.createdAt) : NaN;
  if (user.name.trim().length < 2 ||
    !Number.isFinite(timestamp) || new Date(timestamp).toISOString() !== user.createdAt) {
    throw invalidResponse();
  }
  return user;
};

export const logoutUser = async (): Promise<void> => {
  await deleteToken();
};
