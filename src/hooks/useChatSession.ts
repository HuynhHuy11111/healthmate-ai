import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { ApiError } from '@/services/apiClient';
import * as chatApi from '@/services/chat.service';
import type {
  ChatBackendErrorCode,
  ChatConsentRecord,
  RemoteChatConversation,
  RemoteChatMessage,
  UpdateChatConsentInput,
} from '@/types/chat';
import {
  createClientRequestId,
  looksLikePersonalHealthQuestion,
  resolveDeviceTimeZone,
} from '@/utils/chatTimeZone';

export type ChatUiErrorKind =
  | 'network'
  | 'ollama_unavailable'
  | 'storage_unavailable'
  | 'timeout'
  | 'ai_consent_required'
  | 'health_consent_required'
  | 'not_found'
  | 'unauthorized'
  | 'invalid_timezone'
  | 'busy'
  | 'validation'
  | 'server_error';

export interface ChatUiError {
  kind: ChatUiErrorKind;
  code: ChatBackendErrorCode | null;
  message: string;
  retryable: boolean;
}

export interface PendingChatTurn {
  conversationId: string | null;
  conversationClientRequestId: string;
  clientRequestId: string;
  content: string;
  timeZone: string;
  createdAt: string;
  processingOnServer: boolean;
}

interface SessionScope {
  owner: string;
  threadEpoch: number;
}

export interface UseChatSessionOptions {
  resolveTimeZone?: () => string | null;
  slowThresholdMs?: number;
}

const sortChronological = (items: RemoteChatMessage[]): RemoteChatMessage[] => {
  const byId = new Map<string, RemoteChatMessage>();
  for (const item of items) {
    byId.set(item.id, item);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const timeDiff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return timeDiff !== 0 ? timeDiff : a.id.localeCompare(b.id);
  });
};

const mergeConversations = (
  existing: RemoteChatConversation[],
  incoming: RemoteChatConversation[],
): RemoteChatConversation[] => {
  const byId = new Map<string, RemoteChatConversation>();
  for (const conv of [...existing, ...incoming]) {
    byId.set(conv.id, conv);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const timeDiff = Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt);
    return timeDiff !== 0 ? timeDiff : b.id.localeCompare(a.id);
  });
};

export const classifyChatError = (error: unknown): ChatUiError => {
  if (error instanceof ApiError) {
    if (error.kind === 'network') {
      return {
        kind: 'network',
        code: null,
        message: 'Mất kết nối tới máy chủ Backend. Vui lòng kiểm tra mạng và nhấn Thử lại.',
        retryable: true,
      };
    }

    const code = chatApi.readChatErrorCode(error);
    const status = error.status;

    if (status === 401 || code === 'UNAUTHORIZED') {
      return {
        kind: 'unauthorized',
        code: 'UNAUTHORIZED',
        message: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
        retryable: false,
      };
    }

    if (status === 403 && code === 'HEALTH_DATA_CONSENT_REQUIRED') {
      return {
        kind: 'health_consent_required',
        code: 'HEALTH_DATA_CONSENT_REQUIRED',
        message:
          'Câu hỏi này cần quyền sử dụng dữ liệu sức khỏe cá nhân. Bạn có thể bật quyền trong mục Quản lý quyền đồng ý.',
        retryable: false,
      };
    }

    if (status === 403) {
      return {
        kind: 'ai_consent_required',
        code: code ?? 'AI_CONSENT_REQUIRED',
        message:
          'Bạn cần đồng ý xử lý hội thoại bằng AI (hoặc xác nhận lại quyền đồng ý vừa thay đổi) để tiếp tục.',
        retryable: false,
      };
    }

    if (status === 404 || code === 'CONVERSATION_NOT_FOUND') {
      return {
        kind: 'not_found',
        code: 'CONVERSATION_NOT_FOUND',
        message: 'Cuộc hội thoại này không tồn tại hoặc đã bị xóa.',
        retryable: false,
      };
    }

    if (code === 'INVALID_TIMEZONE') {
      return {
        kind: 'invalid_timezone',
        code: 'INVALID_TIMEZONE',
        message: 'Múi giờ của thiết bị không hợp lệ nên không thể xác định ngày sức khỏe.',
        retryable: false,
      };
    }

    if (status === 400 || status === 413 || code === 'VALIDATION_ERROR' || code === 'INVALID_DATE') {
      return {
        kind: 'validation',
        code: code ?? 'VALIDATION_ERROR',
        message: 'Nội dung yêu cầu không hợp lệ (tối đa 300 ký tự). Vui lòng kiểm tra lại.',
        retryable: false,
      };
    }

    if (status === 409 && code === 'CONVERSATION_BUSY') {
      return {
        kind: 'busy',
        code: 'CONVERSATION_BUSY',
        message: 'Đang có một lượt hỏi khác được xử lý. Vui lòng đợi giây lát rồi thử lại.',
        retryable: true,
      };
    }

    if (status === 409) {
      return {
        kind: 'validation',
        code: code ?? 'IDEMPOTENCY_CONFLICT',
        message: 'Lượt gửi trước không thể thử lại với nội dung khác. Hãy gửi câu hỏi mới.',
        retryable: false,
      };
    }

    if (status === 503 && code === 'AI_PROVIDER_UNAVAILABLE') {
      return {
        kind: 'ollama_unavailable',
        code: 'AI_PROVIDER_UNAVAILABLE',
        message:
          'HealthAI hiện không khả dụng. Vui lòng kiểm tra dịch vụ AI cục bộ rồi nhấn Thử lại.',
        retryable: true,
      };
    }

    if (status === 503) {
      return {
        kind: 'storage_unavailable',
        code: code ?? 'CHAT_STORAGE_UNAVAILABLE',
        message: 'Dịch vụ lưu trữ hội thoại tạm thời gián đoạn. Vui lòng thử lại sau giây lát.',
        retryable: true,
      };
    }

    if (status === 504 || code === 'AI_TIMEOUT') {
      return {
        kind: 'timeout',
        code: 'AI_TIMEOUT',
        message: 'Mô hình AI phản hồi quá thời gian chờ (Timeout). Bạn có thể nhấn Thử gửi lại.',
        retryable: true,
      };
    }
  }

  return {
    kind: 'server_error',
    code: chatApi.readChatErrorCode(error),
    message: 'Không thể xử lý phản hồi AI lúc này. Bạn có thể nhấn Thử gửi lại.',
    retryable: true,
  };
};

export function useChatSession(accountId: string | null, options: UseChatSessionOptions = {}) {
  const timeZoneResolver = options.resolveTimeZone ?? resolveDeviceTimeZone;
  const slowThresholdMs = options.slowThresholdMs ?? 8_000;

  const sessionRef = useRef<SessionScope | null>(null);
  const sendLockRef = useRef(false);
  const createConvLockRef = useRef(false);
  const consentLockRef = useRef(false);
  const deleteLockRef = useRef<string | null>(null);
  const deleteKeysRef = useRef<Map<string, string>>(new Map());
  const pendingCreateConvKeyRef = useRef<string | null>(null);
  const pendingTurnRef = useRef<PendingChatTurn | null>(null);
  const activeConversationIdRef = useRef<string | null>(null);
  const consentRef = useRef<ChatConsentRecord | null>(null);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [initializing, setInitializing] = useState(false);
  const [consent, setConsent] = useState<ChatConsentRecord | null>(null);
  const [consentSaving, setConsentSaving] = useState(false);
  const [conversations, setConversations] = useState<RemoteChatConversation[]>([]);
  const [conversationsNextCursor, setConversationsNextCursor] = useState<string | null>(null);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMoreConversations, setLoadingMoreConversations] = useState(false);
  const [creatingConversation, setCreatingConversation] = useState(false);
  const [deletingConversationId, setDeletingConversationId] = useState<string | null>(null);

  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<RemoteChatMessage[]>([]);
  const [messagesNextCursor, setMessagesNextCursor] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);

  const [sending, setSending] = useState(false);
  const [isSlowResponse, setIsSlowResponse] = useState(false);
  const [pendingTurn, setPendingTurn] = useState<PendingChatTurn | null>(null);
  const [error, setError] = useState<ChatUiError | null>(null);
  const [personalHealthHintVisible, setPersonalHealthHintVisible] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  const clearSlowTimer = useCallback(() => {
    if (slowTimerRef.current !== null) {
      clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
    setIsSlowResponse(false);
  }, []);

  const writeConsent = useCallback((next: ChatConsentRecord | null) => {
    consentRef.current = next;
    setConsent(next);
  }, []);

  const writeActiveConversationId = useCallback((next: string | null) => {
    activeConversationIdRef.current = next;
    setActiveConversationId(next);
  }, []);

  const writePendingTurn = useCallback((next: PendingChatTurn | null) => {
    pendingTurnRef.current = next;
    setPendingTurn(next);
  }, []);

  const clearAccountData = useCallback(() => {
    clearSlowTimer();
    sendLockRef.current = false;
    createConvLockRef.current = false;
    consentLockRef.current = false;
    deleteLockRef.current = null;
    deleteKeysRef.current.clear();
    pendingCreateConvKeyRef.current = null;
    writeConsent(null);
    setConsentSaving(false);
    setConversations([]);
    setConversationsNextCursor(null);
    setLoadingConversations(false);
    setLoadingMoreConversations(false);
    setCreatingConversation(false);
    setDeletingConversationId(null);
    writeActiveConversationId(null);
    setMessages([]);
    setMessagesNextCursor(null);
    setLoadingMessages(false);
    setLoadingOlderMessages(false);
    setSending(false);
    writePendingTurn(null);
    setError(null);
    setPersonalHealthHintVisible(false);
  }, [clearSlowTimer, writeActiveConversationId, writeConsent, writePendingTurn]);

  const handleUnauthorized = useCallback(
    (uiError: ChatUiError) => {
      clearAccountData();
      setSessionExpired(true);
      setError(uiError);
    },
    [clearAccountData],
  );

  const openConversationInternal = useCallback(
    async (scope: SessionScope, conversationId: string) => {
      const epoch = ++scope.threadEpoch;
      const isCurrentThread = () =>
        sessionRef.current === scope && scope.threadEpoch === epoch;

      writeActiveConversationId(conversationId);
      setMessages([]);
      setMessagesNextCursor(null);
      writePendingTurn(null);
      setError(null);
      setPersonalHealthHintVisible(false);
      setLoadingMessages(true);

      try {
        const page = await chatApi.listChatMessages(
          conversationId,
          { limit: 20 },
          isCurrentThread,
        );
        if (!isCurrentThread()) return;
        setMessages(sortChronological(page.messages));
        setMessagesNextCursor(page.nextCursor);
      } catch (err) {
        if (!isCurrentThread()) return;
        const classified = classifyChatError(err);
        if (classified.kind === 'unauthorized') {
          handleUnauthorized(classified);
          return;
        }
        if (classified.kind === 'not_found') {
          setConversations((prev) => prev.filter((c) => c.id !== conversationId));
          writeActiveConversationId(null);
        }
        setError(classified);
      } finally {
        if (isCurrentThread()) {
          setLoadingMessages(false);
        }
      }
    },
    [handleUnauthorized, writeActiveConversationId, writePendingTurn],
  );

  const initializeSession = useCallback(
    async (scope: SessionScope) => {
      const isCurrent = () => sessionRef.current === scope;
      setInitializing(true);
      setLoadingConversations(true);
      setError(null);
      setSessionExpired(false);

      try {
        const [fetchedConsent, convPage] = await Promise.all([
          chatApi.getChatConsent(isCurrent),
          chatApi.listChatConversations({ limit: 20 }, isCurrent),
        ]);
        if (!isCurrent()) return;
        writeConsent(fetchedConsent);
        const ordered = mergeConversations([], convPage.conversations);
        setConversations(ordered);
        setConversationsNextCursor(convPage.nextCursor);

        if (ordered.length > 0 && fetchedConsent.aiProcessingConsent) {
          await openConversationInternal(scope, ordered[0].id);
        }
      } catch (err) {
        if (!isCurrent()) return;
        const classified = classifyChatError(err);
        if (classified.kind === 'unauthorized') {
          handleUnauthorized(classified);
          return;
        }
        setError(classified);
      } finally {
        if (isCurrent()) {
          setInitializing(false);
          setLoadingConversations(false);
        }
      }
    },
    [handleUnauthorized, openConversationInternal, writeConsent],
  );

  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Account changes must clear prior-user data before paint.
    clearAccountData();
    setSessionExpired(false);
    if (!accountId) {
      sessionRef.current = null;
      setInitializing(false);
      return;
    }
    const scope: SessionScope = { owner: accountId, threadEpoch: 0 };
    sessionRef.current = scope;
    void initializeSession(scope);
    return () => {
      sessionRef.current = null;
      clearSlowTimer();
    };
  }, [accountId, clearAccountData, clearSlowTimer, initializeSession]);

  const refreshConsent = useCallback(async (): Promise<ChatConsentRecord | null> => {
    const scope = sessionRef.current;
    if (!scope || scope.owner !== accountId) return null;
    const isCurrent = () => sessionRef.current === scope;
    try {
      const latest = await chatApi.getChatConsent(isCurrent);
      if (!isCurrent()) return null;
      writeConsent(latest);
      if (latest.healthDataConsent) {
        setPersonalHealthHintVisible(false);
      }
      return latest;
    } catch (err) {
      if (!isCurrent()) return null;
      const classified = classifyChatError(err);
      if (classified.kind === 'unauthorized') {
        handleUnauthorized(classified);
      } else {
        setError(classified);
      }
      return null;
    }
  }, [accountId, handleUnauthorized, writeConsent]);

  const updateConsent = useCallback(
    async (patch: UpdateChatConsentInput): Promise<ChatConsentRecord | null> => {
      const scope = sessionRef.current;
      if (!scope || scope.owner !== accountId || consentLockRef.current) return null;
      const isCurrent = () => sessionRef.current === scope;

      consentLockRef.current = true;
      setConsentSaving(true);
      setError(null);

      try {
        await chatApi.updateChatConsent(patch, isCurrent);
        if (!isCurrent()) return null;
        // Re-read authoritative state from GET /api/chat/consent so state is always synced from Backend
        const synced = await chatApi.getChatConsent(isCurrent);
        if (!isCurrent()) return null;
        writeConsent(synced);
        if (synced.healthDataConsent) {
          setPersonalHealthHintVisible(false);
        }
        return synced;
      } catch (err) {
        if (!isCurrent()) return null;
        const classified = classifyChatError(err);
        if (classified.kind === 'unauthorized') {
          handleUnauthorized(classified);
        } else {
          setError(classified);
        }
        return null;
      } finally {
        consentLockRef.current = false;
        if (isCurrent()) {
          setConsentSaving(false);
        }
      }
    },
    [accountId, handleUnauthorized, writeConsent],
  );

  const refreshConversations = useCallback(async (): Promise<void> => {
    const scope = sessionRef.current;
    if (!scope || scope.owner !== accountId) return;
    const isCurrent = () => sessionRef.current === scope;
    setLoadingConversations(true);
    try {
      const page = await chatApi.listChatConversations({ limit: 20 }, isCurrent);
      if (!isCurrent()) return;
      setConversations(mergeConversations([], page.conversations));
      setConversationsNextCursor(page.nextCursor);
    } catch (err) {
      if (!isCurrent()) return;
      const classified = classifyChatError(err);
      if (classified.kind === 'unauthorized') handleUnauthorized(classified);
      else setError(classified);
    } finally {
      if (isCurrent()) setLoadingConversations(false);
    }
  }, [accountId, handleUnauthorized]);

  const loadMoreConversations = useCallback(async (): Promise<void> => {
    const scope = sessionRef.current;
    if (!scope || scope.owner !== accountId || !conversationsNextCursor || loadingMoreConversations) {
      return;
    }
    const isCurrent = () => sessionRef.current === scope;
    setLoadingMoreConversations(true);
    try {
      const page = await chatApi.listChatConversations(
        { limit: 20, cursor: conversationsNextCursor },
        isCurrent,
      );
      if (!isCurrent()) return;
      setConversations((prev) => mergeConversations(prev, page.conversations));
      setConversationsNextCursor(page.nextCursor);
    } catch (err) {
      if (!isCurrent()) return;
      const classified = classifyChatError(err);
      if (classified.kind === 'unauthorized') handleUnauthorized(classified);
      else setError(classified);
    } finally {
      if (isCurrent()) setLoadingMoreConversations(false);
    }
  }, [accountId, conversationsNextCursor, handleUnauthorized, loadingMoreConversations]);

  const createConversation = useCallback(
    async (title?: string): Promise<RemoteChatConversation | null> => {
      const scope = sessionRef.current;
      if (!scope || scope.owner !== accountId || createConvLockRef.current || sendLockRef.current) {
        return null;
      }
      const isCurrent = () => sessionRef.current === scope;
      createConvLockRef.current = true;
      setCreatingConversation(true);
      setError(null);

      const clientRequestId =
        pendingCreateConvKeyRef.current ?? createClientRequestId('conv');
      pendingCreateConvKeyRef.current = clientRequestId;

      try {
        const created = await chatApi.createChatConversation(
          { clientRequestId, ...(title?.trim() ? { title: title.trim() } : {}) },
          isCurrent,
        );
        if (!isCurrent()) return null;
        pendingCreateConvKeyRef.current = null;
        scope.threadEpoch += 1;
        setConversations((prev) => mergeConversations([created], prev));
        writeActiveConversationId(created.id);
        setMessages([]);
        setMessagesNextCursor(null);
        writePendingTurn(null);
        setPersonalHealthHintVisible(false);
        return created;
      } catch (err) {
        if (!isCurrent()) return null;
        const classified = classifyChatError(err);
        if (classified.kind !== 'network' && classified.kind !== 'timeout' && classified.kind !== 'storage_unavailable') {
          pendingCreateConvKeyRef.current = null;
        }
        if (classified.kind === 'unauthorized') handleUnauthorized(classified);
        else setError(classified);
        return null;
      } finally {
        createConvLockRef.current = false;
        if (isCurrent()) setCreatingConversation(false);
      }
    },
    [accountId, handleUnauthorized, writeActiveConversationId, writePendingTurn],
  );

  const selectConversation = useCallback(
    async (conversationId: string): Promise<void> => {
      const scope = sessionRef.current;
      if (!scope || scope.owner !== accountId || sendLockRef.current) return;
      await openConversationInternal(scope, conversationId);
    },
    [accountId, openConversationInternal],
  );

  const loadOlderMessages = useCallback(async (): Promise<boolean> => {
    const scope = sessionRef.current;
    const convId = activeConversationIdRef.current;
    if (
      !scope ||
      scope.owner !== accountId ||
      !convId ||
      !messagesNextCursor ||
      loadingOlderMessages
    ) {
      return false;
    }
    const epoch = scope.threadEpoch;
    const isCurrentThread = () =>
      sessionRef.current === scope && scope.threadEpoch === epoch;

    setLoadingOlderMessages(true);
    try {
      const page = await chatApi.listChatMessages(
        convId,
        { limit: 20, cursor: messagesNextCursor },
        isCurrentThread,
      );
      if (!isCurrentThread()) return false;
      setMessages((prev) => sortChronological([...page.messages, ...prev]));
      setMessagesNextCursor(page.nextCursor);
      return page.messages.length > 0;
    } catch (err) {
      if (!isCurrentThread()) return false;
      const classified = classifyChatError(err);
      if (classified.kind === 'unauthorized') handleUnauthorized(classified);
      else setError(classified);
      return false;
    } finally {
      if (isCurrentThread()) setLoadingOlderMessages(false);
    }
  }, [accountId, handleUnauthorized, loadingOlderMessages, messagesNextCursor]);

  const executeTurn = useCallback(
    async (turn: PendingChatTurn): Promise<boolean> => {
      const scope = sessionRef.current;
      if (!scope || scope.owner !== accountId || sendLockRef.current) return false;

      const epoch = scope.threadEpoch;
      const isCurrentThread = () =>
        sessionRef.current === scope && scope.threadEpoch === epoch;

      sendLockRef.current = true;
      setSending(true);
      setError(null);
      clearSlowTimer();
      slowTimerRef.current = setTimeout(() => {
        if (isCurrentThread()) setIsSlowResponse(true);
      }, slowThresholdMs);

      let targetConversationId = turn.conversationId;

      try {
        if (!targetConversationId) {
          const autoTitle = turn.content.slice(0, 80);
          const createdConv = await chatApi.createChatConversation(
            { clientRequestId: turn.conversationClientRequestId, title: autoTitle },
            isCurrentThread,
          );
          if (!isCurrentThread()) return false;
          targetConversationId = createdConv.id;
          const updatedTurn: PendingChatTurn = {
            ...turn,
            conversationId: createdConv.id,
          };
          writePendingTurn(updatedTurn);
          writeActiveConversationId(createdConv.id);
          setConversations((prev) => mergeConversations([createdConv], prev));
        }

        const response = await chatApi.sendChatMessage(
          targetConversationId,
          {
            clientRequestId: turn.clientRequestId,
            content: turn.content,
            timeZone: turn.timeZone,
          },
          isCurrentThread,
        );
        if (!isCurrentThread()) return false;

        if (response.status === 'processing' || response.assistantMessage === null) {
          setMessages((prev) =>
            sortChronological([
              ...prev.filter((m) => m.clientRequestId !== turn.clientRequestId),
              response.userMessage,
            ]),
          );
          writePendingTurn({
            ...turn,
            conversationId: targetConversationId,
            processingOnServer: true,
          });
          setError({
            kind: 'busy',
            code: null,
            message:
              'Câu hỏi đang được máy chủ AI xử lý (HTTP 202). Nhấn Thử lại sau vài giây để nhận câu trả lời.',
            retryable: true,
          });
          return false;
        }

        const assistantMsg = response.assistantMessage;
        setMessages((prev) =>
          sortChronological([
            ...prev.filter(
              (m) =>
                m.clientRequestId !== turn.clientRequestId &&
                m.replyToMessageId !== response.userMessage.id,
            ),
            response.userMessage,
            assistantMsg,
          ]),
        );
        writePendingTurn(null);
        setConversations((prev) => {
          const existing = prev.find((c) => c.id === targetConversationId);
          if (!existing) return prev;
          return mergeConversations(
            [{ ...existing, lastMessageAt: assistantMsg.createdAt, updatedAt: assistantMsg.createdAt }],
            prev,
          );
        });

        if (!consentRef.current?.healthDataConsent && looksLikePersonalHealthQuestion(turn.content)) {
          setPersonalHealthHintVisible(true);
        }
        return true;
      } catch (err) {
        if (!isCurrentThread()) return false;
        const classified = classifyChatError(err);
        if (classified.kind === 'unauthorized') {
          handleUnauthorized(classified);
          return false;
        }
        if (classified.kind === 'ai_consent_required' || classified.kind === 'health_consent_required') {
          if (classified.kind === 'health_consent_required') {
            setPersonalHealthHintVisible(true);
          }
          void refreshConsent();
        }
        if (classified.kind === 'not_found' && targetConversationId) {
          setConversations((prev) => prev.filter((c) => c.id !== targetConversationId));
          writeActiveConversationId(null);
          writePendingTurn(null);
        } else if (!classified.retryable) {
          writePendingTurn(null);
        }
        setError(classified);
        return false;
      } finally {
        clearSlowTimer();
        sendLockRef.current = false;
        if (isCurrentThread()) {
          setSending(false);
        }
      }
    },
    [
      accountId,
      clearSlowTimer,
      handleUnauthorized,
      refreshConsent,
      slowThresholdMs,
      writeActiveConversationId,
      writePendingTurn,
    ],
  );

  const sendMessage = useCallback(
    async (rawContent: string): Promise<boolean> => {
      const scope = sessionRef.current;
      if (!scope || scope.owner !== accountId || sendLockRef.current) return false;

      const content = rawContent.trim();
      if (!content) return false;
      if (content.length > chatApi.CHAT_INPUT_MAX_LENGTH) {
        setError({
          kind: 'validation',
          code: 'VALIDATION_ERROR',
          message: `Câu hỏi tối đa ${chatApi.CHAT_INPUT_MAX_LENGTH} ký tự.`,
          retryable: false,
        });
        return false;
      }

      if (!consentRef.current?.aiProcessingConsent) {
        setError({
          kind: 'ai_consent_required',
          code: 'AI_CONSENT_REQUIRED',
          message: 'Bạn cần đồng ý xử lý hội thoại bằng AI trước khi gửi tin nhắn.',
          retryable: false,
        });
        return false;
      }

      const timeZone = timeZoneResolver();
      if (!timeZone) {
        setError({
          kind: 'invalid_timezone',
          code: 'INVALID_TIMEZONE',
          message:
            'Không xác định được múi giờ IANA hợp lệ từ thiết bị. Không thể gửi yêu cầu.',
          retryable: false,
        });
        return false;
      }

      const nextTurn: PendingChatTurn = {
        conversationId: activeConversationIdRef.current,
        conversationClientRequestId: createClientRequestId('conv'),
        clientRequestId: createClientRequestId('msg'),
        content,
        timeZone,
        createdAt: new Date().toISOString(),
        processingOnServer: false,
      };

      writePendingTurn(nextTurn);
      return executeTurn(nextTurn);
    },
    [accountId, executeTurn, timeZoneResolver, writePendingTurn],
  );

  const retryPendingTurn = useCallback(async (): Promise<boolean> => {
    const existing = pendingTurnRef.current;
    if (!existing || sendLockRef.current) return false;
    if (!consentRef.current?.aiProcessingConsent) {
      setError({
        kind: 'ai_consent_required',
        code: 'AI_CONSENT_REQUIRED',
        message: 'Bạn cần đồng ý xử lý hội thoại bằng AI trước khi thử gửi lại.',
        retryable: false,
      });
      return false;
    }
    return executeTurn(existing);
  }, [executeTurn]);

  const dismissPendingTurn = useCallback(() => {
    if (sendLockRef.current) return;
    writePendingTurn(null);
    setError(null);
  }, [writePendingTurn]);

  const deleteConversation = useCallback(
    async (conversationId: string): Promise<boolean> => {
      const scope = sessionRef.current;
      if (!scope || scope.owner !== accountId || deleteLockRef.current) return false;

      const isCurrent = () => sessionRef.current === scope;
      deleteLockRef.current = conversationId;
      setDeletingConversationId(conversationId);
      setError(null);

      let key = deleteKeysRef.current.get(conversationId);
      if (!key) {
        key = createClientRequestId('del');
        deleteKeysRef.current.set(conversationId, key);
      }

      try {
        await chatApi.deleteChatConversation(conversationId, key, isCurrent);
        if (!isCurrent()) return false;
        deleteKeysRef.current.delete(conversationId);
        setConversations((prev) => prev.filter((c) => c.id !== conversationId));

        if (activeConversationIdRef.current === conversationId) {
          scope.threadEpoch += 1;
          writeActiveConversationId(null);
          setMessages([]);
          setMessagesNextCursor(null);
          writePendingTurn(null);
          setPersonalHealthHintVisible(false);
        }
        return true;
      } catch (err) {
        if (!isCurrent()) return false;
        const classified = classifyChatError(err);
        if (classified.kind === 'unauthorized') {
          handleUnauthorized(classified);
        } else if (classified.kind === 'not_found') {
          deleteKeysRef.current.delete(conversationId);
          setConversations((prev) => prev.filter((c) => c.id !== conversationId));
          if (activeConversationIdRef.current === conversationId) {
            scope.threadEpoch += 1;
            writeActiveConversationId(null);
            setMessages([]);
            setMessagesNextCursor(null);
            writePendingTurn(null);
          }
          return true;
        } else {
          setError(classified);
        }
        return false;
      } finally {
        deleteLockRef.current = null;
        if (isCurrent()) setDeletingConversationId(null);
      }
    },
    [accountId, handleUnauthorized, writeActiveConversationId, writePendingTurn],
  );

  // Merge server messages with any not-yet-persisted optimistic/retryable pending turn without duplicating
  const hasServerPendingUserMsg =
    !!pendingTurn && messages.some((m) => m.clientRequestId === pendingTurn.clientRequestId);
  const displayMessages: RemoteChatMessage[] =
    pendingTurn && !hasServerPendingUserMsg
      ? [
          ...messages,
          {
            id: `local-${pendingTurn.clientRequestId}`,
            role: 'user',
            content: pendingTurn.content,
            clientRequestId: pendingTurn.clientRequestId,
            status: sending ? 'processing' : 'retryable_failed',
            createdAt: pendingTurn.createdAt,
          },
        ]
      : messages;

  return {
    initializing,
    consent,
    consentSaving,
    conversations,
    conversationsNextCursor,
    hasMoreConversations: conversationsNextCursor !== null,
    loadingConversations,
    loadingMoreConversations,
    creatingConversation,
    deletingConversationId,
    activeConversationId,
    messages: displayMessages,
    messagesNextCursor,
    hasOlderMessages: messagesNextCursor !== null,
    loadingMessages,
    loadingOlderMessages,
    sending,
    isSlowResponse,
    pendingTurn,
    error,
    personalHealthHintVisible,
    sessionExpired,
    deviceTimeZone: timeZoneResolver(),
    clearError: () => setError(null),
    dismissPersonalHealthHint: () => setPersonalHealthHintVisible(false),
    refreshConsent,
    updateConsent,
    refreshConversations,
    loadMoreConversations,
    createConversation,
    selectConversation,
    loadOlderMessages,
    sendMessage,
    retryPendingTurn,
    dismissPendingTurn,
    deleteConversation,
  };
}
