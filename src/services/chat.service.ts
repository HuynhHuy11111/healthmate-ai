import { ApiError, apiClient } from '@/services/apiClient';
import { getToken } from '@/services/tokenStorage';
import type {
  ChatBackendErrorCode,
  ChatConsentRecord,
  ChatConversationPage,
  ChatMessagePage,
  CreateChatConversationInput,
  DeleteChatConversationResult,
  RemoteChatConversation,
  RemoteChatMessage,
  RemoteChatMessageStatus,
  SendChatMessageInput,
  SendChatMessageResult,
  UpdateChatConsentInput,
} from '@/types/chat';
import { isValidIanaTimeZone } from '@/utils/chatTimeZone';

export const CHAT_INPUT_MAX_LENGTH = 300;
export const CHAT_TITLE_MAX_LENGTH = 120;

const MESSAGE_STATUSES: readonly RemoteChatMessageStatus[] = [
  'pending',
  'processing',
  'completed',
  'retryable_failed',
  'failed',
];

const invalidResponse = () => new ApiError('Invalid chat response', 'invalid-response');
const badRequest = (message = 'Invalid chat request', code: ChatBackendErrorCode = 'VALIDATION_ERROR') =>
  new ApiError(message, 'http', { status: 400, data: { success: false, message, code } });

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isObjectId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

const isRequestKey = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.trim().length >= 1 &&
  value.trim().length <= 128 &&
  /^[\w.:-]+$/.test(value.trim());

const isIsoTimestamp = (value: unknown): value is string =>
  typeof value === 'string' &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;

const isCursor = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length >= 1 &&
  value.length <= 512 &&
  /^[\w-]+$/.test(value);

const requireAuth = async (isSessionActive?: () => boolean): Promise<{ token: string }> => {
  const token = await getToken();
  if (!token?.trim() || (isSessionActive && !isSessionActive())) {
    throw new ApiError('Sign in to use HealthMate AI Chat', 'http', {
      status: 401,
      data: { success: false, message: 'Unauthorized', code: 'UNAUTHORIZED' },
    });
  }
  return { token };
};

const readEnvelopeData = (payload: unknown): Record<string, unknown> => {
  if (
    !isObject(payload) ||
    payload.success !== true ||
    typeof payload.message !== 'string' ||
    !isObject(payload.data)
  ) {
    throw invalidResponse();
  }
  return payload.data;
};

const isConsentRecord = (value: unknown): value is ChatConsentRecord =>
  isObject(value) &&
  typeof value.aiProcessingConsent === 'boolean' &&
  typeof value.healthDataConsent === 'boolean' &&
  typeof value.policyVersion === 'string' &&
  value.policyVersion.length > 0 &&
  (value.revision === null || (typeof value.revision === 'string' && value.revision.length > 0));

const isConversation = (value: unknown): value is RemoteChatConversation =>
  isObject(value) &&
  isObjectId(value.id) &&
  typeof value.title === 'string' &&
  value.title.length > 0 &&
  isIsoTimestamp(value.lastMessageAt) &&
  isIsoTimestamp(value.createdAt) &&
  isIsoTimestamp(value.updatedAt);

const isMessage = (value: unknown): value is RemoteChatMessage =>
  isObject(value) &&
  isObjectId(value.id) &&
  (value.role === 'user' || value.role === 'assistant') &&
  typeof value.content === 'string' &&
  value.content.length > 0 &&
  (value.clientRequestId === undefined || typeof value.clientRequestId === 'string') &&
  (value.replyToMessageId === undefined || isObjectId(value.replyToMessageId)) &&
  typeof value.status === 'string' &&
  MESSAGE_STATUSES.includes(value.status as RemoteChatMessageStatus) &&
  isIsoTimestamp(value.createdAt);

const buildPageQuery = (options?: { limit?: number; cursor?: string | null }): string => {
  const params: string[] = [];
  if (options?.limit !== undefined) {
    if (!Number.isInteger(options.limit) || options.limit < 1 || options.limit > 50) {
      throw badRequest('Invalid page limit');
    }
    params.push(`limit=${options.limit}`);
  }
  if (options?.cursor) {
    if (!isCursor(options.cursor)) {
      throw badRequest('Invalid pagination cursor');
    }
    params.push(`cursor=${encodeURIComponent(options.cursor)}`);
  }
  return params.length > 0 ? `?${params.join('&')}` : '';
};

const requireConversationPath = (conversationId: string): string => {
  if (!isObjectId(conversationId)) {
    throw badRequest('Invalid conversation ID');
  }
  return `/chat/conversations/${conversationId.toLowerCase()}`;
};

export const readChatErrorCode = (error: unknown): ChatBackendErrorCode | null => {
  if (!(error instanceof ApiError)) return null;
  if (isObject(error.data) && typeof error.data.code === 'string') {
    return error.data.code as ChatBackendErrorCode;
  }
  if (error.status === 401) return 'UNAUTHORIZED';
  return null;
};

export const getChatConsent = async (
  isSessionActive?: () => boolean,
): Promise<ChatConsentRecord> => {
  const { consent } = readEnvelopeData(
    await apiClient.get<unknown>('/chat/consent', await requireAuth(isSessionActive)),
  );
  if (!isConsentRecord(consent)) throw invalidResponse();
  return consent;
};

export const updateChatConsent = async (
  input: UpdateChatConsentInput,
  isSessionActive?: () => boolean,
): Promise<ChatConsentRecord> => {
  const body: UpdateChatConsentInput = {};
  if (typeof input.aiProcessingConsent === 'boolean') {
    body.aiProcessingConsent = input.aiProcessingConsent;
  }
  if (typeof input.healthDataConsent === 'boolean') {
    body.healthDataConsent = input.healthDataConsent;
  }
  if (Object.keys(body).length === 0) {
    throw badRequest('At least one consent field is required');
  }
  const { consent } = readEnvelopeData(
    await apiClient.put<unknown>('/chat/consent', {
      ...(await requireAuth(isSessionActive)),
      body,
    }),
  );
  if (!isConsentRecord(consent)) throw invalidResponse();
  return consent;
};

export const listChatConversations = async (
  options?: { limit?: number; cursor?: string | null },
  isSessionActive?: () => boolean,
): Promise<ChatConversationPage> => {
  const query = buildPageQuery(options);
  const { conversations, nextCursor } = readEnvelopeData(
    await apiClient.get<unknown>(`/chat/conversations${query}`, await requireAuth(isSessionActive)),
  );
  if (
    !Array.isArray(conversations) ||
    !conversations.every(isConversation) ||
    (nextCursor !== null && !isCursor(nextCursor))
  ) {
    throw invalidResponse();
  }
  return { conversations, nextCursor };
};

export const createChatConversation = async (
  input: CreateChatConversationInput,
  isSessionActive?: () => boolean,
): Promise<RemoteChatConversation> => {
  if (!isRequestKey(input.clientRequestId)) {
    throw badRequest('Invalid clientRequestId');
  }
  const trimmedTitle = input.title?.trim();
  if (trimmedTitle !== undefined && (trimmedTitle.length < 1 || trimmedTitle.length > CHAT_TITLE_MAX_LENGTH)) {
    throw badRequest('Invalid conversation title');
  }
  const body: { clientRequestId: string; title?: string } = {
    clientRequestId: input.clientRequestId.trim(),
    ...(trimmedTitle ? { title: trimmedTitle } : {}),
  };
  const { conversation } = readEnvelopeData(
    await apiClient.post<unknown>('/chat/conversations', {
      ...(await requireAuth(isSessionActive)),
      body,
    }),
  );
  if (!isConversation(conversation)) throw invalidResponse();
  return conversation;
};

export const listChatMessages = async (
  conversationId: string,
  options?: { limit?: number; cursor?: string | null },
  isSessionActive?: () => boolean,
): Promise<ChatMessagePage> => {
  const basePath = requireConversationPath(conversationId);
  const query = buildPageQuery(options);
  const { messages, nextCursor } = readEnvelopeData(
    await apiClient.get<unknown>(`${basePath}/messages${query}`, await requireAuth(isSessionActive)),
  );
  if (
    !Array.isArray(messages) ||
    !messages.every(isMessage) ||
    (nextCursor !== null && !isCursor(nextCursor))
  ) {
    throw invalidResponse();
  }
  return { messages, nextCursor };
};

export const sendChatMessage = async (
  conversationId: string,
  input: SendChatMessageInput,
  isSessionActive?: () => boolean,
): Promise<SendChatMessageResult> => {
  const basePath = requireConversationPath(conversationId);
  if (!isRequestKey(input.clientRequestId)) {
    throw badRequest('Invalid clientRequestId');
  }
  const content = input.content.trim();
  if (!content || content.length > CHAT_INPUT_MAX_LENGTH) {
    throw badRequest('Invalid message content');
  }
  const timeZone = input.timeZone.trim();
  if (!isValidIanaTimeZone(timeZone)) {
    throw badRequest('Invalid IANA timezone', 'INVALID_TIMEZONE');
  }

  // Strictly send ONLY content, clientRequestId, and context.timeZone.
  // Never attach userId, localDate, or any frontend health snapshot.
  const body = {
    clientRequestId: input.clientRequestId.trim(),
    content,
    context: {
      timeZone,
    },
  };

  const data = readEnvelopeData(
    await apiClient.post<unknown>(`${basePath}/messages`, {
      ...(await requireAuth(isSessionActive)),
      body,
    }),
  );

  if (!isMessage(data.userMessage) || data.userMessage.role !== 'user') {
    throw invalidResponse();
  }

  if (data.status === 'processing') {
    if (data.assistantMessage !== null) throw invalidResponse();
    return {
      userMessage: data.userMessage,
      assistantMessage: null,
      status: 'processing',
    };
  }

  if (
    data.status !== 'completed' ||
    !isMessage(data.assistantMessage) ||
    data.assistantMessage.role !== 'assistant'
  ) {
    throw invalidResponse();
  }

  return {
    userMessage: data.userMessage,
    assistantMessage: data.assistantMessage,
    status: 'completed',
  };
};

export const deleteChatConversation = async (
  conversationId: string,
  idempotencyKey: string,
  isSessionActive?: () => boolean,
): Promise<DeleteChatConversationResult> => {
  const basePath = requireConversationPath(conversationId);
  if (!isRequestKey(idempotencyKey)) {
    throw badRequest('Invalid delete Idempotency-Key');
  }
  const { token } = await requireAuth(isSessionActive);
  const result = readEnvelopeData(
    await apiClient.delete<unknown>(basePath, {
      token,
      headers: {
        'Idempotency-Key': idempotencyKey.trim(),
      },
    }),
  );
  if (!isObjectId(result.id) || result.id.toLowerCase() !== conversationId.toLowerCase()) {
    throw invalidResponse();
  }
  return { id: result.id };
};
