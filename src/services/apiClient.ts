import { API_BASE_URL } from '@/config/api';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type ApiErrorKind = 'http' | 'network' | 'invalid-response';

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly data?: unknown;

  constructor(
    message: string,
    kind: ApiErrorKind,
    options?: { status?: number; data?: unknown },
  ) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = options?.status;
    this.data = options?.data;
  }
}

export interface ApiRequestOptions
  extends Omit<RequestInit, 'body' | 'headers' | 'method'> {
  body?: unknown;
  headers?: HeadersInit;
  token?: string;
}

const buildUrl = (path: string): string =>
  `${API_BASE_URL}/${path.replace(/^\/+/, '')}`;

const getErrorMessage = (data: unknown, fallback: string): string => {
  if (
    typeof data === 'object' &&
    data !== null &&
    'message' in data &&
    typeof data.message === 'string'
  ) {
    return data.message;
  }

  return fallback;
};

const parseJsonResponse = async (response: Response): Promise<unknown> => {
  const responseText = await response.text();

  if (!responseText) {
    return null;
  }

  try {
    return JSON.parse(responseText) as unknown;
  } catch {
    throw new ApiError('The API returned an invalid JSON response', 'invalid-response', {
      status: response.status,
    });
  }
};

const request = async <T>(
  method: HttpMethod,
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> => {
  const { body, headers: customHeaders, token, ...fetchOptions } = options;
  const headers = new Headers(customHeaders);

  headers.set('Accept', 'application/json');

  if (body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;

  try {
    response = await fetch(buildUrl(path), {
      ...fetchOptions,
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Unable to connect to the API', 'network');
  }

  const data = await parseJsonResponse(response);

  if (!response.ok) {
    throw new ApiError(
      getErrorMessage(data, `API request failed with status ${response.status}`),
      'http',
      { status: response.status, data },
    );
  }

  return data as T;
};

export const apiClient = {
  get: <T>(path: string, options?: ApiRequestOptions): Promise<T> =>
    request<T>('GET', path, options),
  post: <T>(path: string, options?: ApiRequestOptions): Promise<T> =>
    request<T>('POST', path, options),
  put: <T>(path: string, options?: ApiRequestOptions): Promise<T> =>
    request<T>('PUT', path, options),
  patch: <T>(path: string, options?: ApiRequestOptions): Promise<T> =>
    request<T>('PATCH', path, options),
  delete: <T>(path: string, options?: ApiRequestOptions): Promise<T> =>
    request<T>('DELETE', path, options),
};
