import { ApiError, apiClient } from '@/services/apiClient';

export interface ApiHealthResult {
  success: true;
  message: string;
  database: 'connected';
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const checkApiHealth = async (): Promise<ApiHealthResult> => {
  const response = await apiClient.get<unknown>('/health');

  if (
    !isRecord(response) ||
    response.success !== true ||
    response.database !== 'connected' ||
    typeof response.message !== 'string'
  ) {
    throw new ApiError('The API health check returned an unhealthy response', 'invalid-response');
  }

  return {
    success: true,
    message: response.message,
    database: 'connected',
  };
};
