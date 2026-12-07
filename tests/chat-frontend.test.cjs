const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

function loadModule(file, imports = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  });
  const exports = {};
  new Function('require', 'exports', outputText)((name) => {
    assert.ok(Object.hasOwn(imports, name), 'Unexpected import: ' + name);
    return imports[name];
  }, exports);
  return exports;
}

class ApiError extends Error {
  constructor(message, kind, options = {}) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = options.status;
    this.data = options.data;
  }
}

const tzUtils = loadModule('src/utils/chatTimeZone.ts');

const conv1 = {
  id: '64a000000000000000000011',
  title: 'Dinh dưỡng hôm nay',
  lastMessageAt: '2026-12-05T04:10:00.000Z',
  createdAt: '2026-12-05T04:00:00.000Z',
  updatedAt: '2026-12-05T04:10:00.000Z',
};

const conv2 = {
  id: '64a000000000000000000012',
  title: 'Kế hoạch vận động',
  lastMessageAt: '2026-12-04T09:00:00.000Z',
  createdAt: '2026-12-04T08:30:00.000Z',
  updatedAt: '2026-12-04T09:00:00.000Z',
};

const msgUser1 = {
  id: '64b000000000000000000001',
  role: 'user',
  content: 'Protein là gì?',
  clientRequestId: 'msg-req-1',
  status: 'completed',
  createdAt: '2026-12-05T04:01:00.000Z',
};

const msgAssistant1 = {
  id: '64b000000000000000000002',
  role: 'assistant',
  content: 'Protein là chất đạm thiết yếu cho cơ thể.',
  replyToMessageId: msgUser1.id,
  status: 'completed',
  createdAt: '2026-12-05T04:01:05.000Z',
};

const msgOlderUser = {
  id: '64b000000000000000000000',
  role: 'user',
  content: 'Xin chào HealthMate AI',
  clientRequestId: 'msg-req-0',
  status: 'completed',
  createdAt: '2026-12-05T04:00:10.000Z',
};

test('TimeZone utility validates IANA timezones, rejects offsets/invalid zones, and detects personal health questions', () => {
  assert.equal(tzUtils.isValidIanaTimeZone('Asia/Ho_Chi_Minh'), true);
  assert.equal(tzUtils.isValidIanaTimeZone('UTC'), true);
  for (const invalid of ['', '+07:00', '-05:00', 'Etc/GMT+7', 'Invalid/Zone', null, undefined]) {
    assert.equal(tzUtils.isValidIanaTimeZone(invalid), false);
    assert.equal(tzUtils.resolveDeviceTimeZone(() => invalid), null);
  }
  assert.equal(tzUtils.resolveDeviceTimeZone(() => 'Asia/Ho_Chi_Minh'), 'Asia/Ho_Chi_Minh');
  assert.equal(tzUtils.looksLikePersonalHealthQuestion('Protein là gì?'), false);
  assert.equal(tzUtils.looksLikePersonalHealthQuestion('Hôm nay tôi ăn bao nhiêu calo?'), true);
  assert.equal(tzUtils.looksLikePersonalHealthQuestion('Đêm qua tôi ngủ bao nhiêu tiếng?'), true);
});

test('Chat API service validates all 7 endpoints, sends only whitelisted fields, and forbids Health Snapshot', async () => {
  const sent = [];
  let token = 'jwt-token-a';
  let consentState = {
    aiProcessingConsent: false,
    healthDataConsent: false,
    policyVersion: 'chat-local-v1',
    revision: null,
  };
  let nextSendResult = {
    userMessage: msgUser1,
    assistantMessage: msgAssistant1,
    status: 'completed',
  };

  const apiClient = {
    get: async (url, options) => {
      sent.push({ method: 'GET', url, options });
      if (url === '/chat/consent') {
        return { success: true, message: 'ok', data: { consent: consentState } };
      }
      if (url.startsWith('/chat/conversations?')) {
        return { success: true, message: 'ok', data: { conversations: [conv1], nextCursor: 'cursor_conv_2' } };
      }
      if (url.includes('/messages')) {
        return {
          success: true,
          message: 'ok',
          data: { messages: [msgAssistant1, msgUser1], nextCursor: 'cursor_msg_older' },
        };
      }
      throw new Error('Unexpected GET ' + url);
    },
    put: async (url, options) => {
      sent.push({ method: 'PUT', url, options });
      consentState = {
        ...consentState,
        ...options.body,
        revision: 'rev-1',
      };
      return { success: true, message: 'ok', data: { consent: consentState } };
    },
    post: async (url, options) => {
      sent.push({ method: 'POST', url, options });
      if (url === '/chat/conversations') {
        return { success: true, message: 'ok', data: { conversation: conv1 } };
      }
      if (url.endsWith('/messages')) {
        return { success: true, message: 'ok', data: nextSendResult };
      }
      throw new Error('Unexpected POST ' + url);
    },
    delete: async (url, options) => {
      sent.push({ method: 'DELETE', url, options });
      return { success: true, message: 'ok', data: { id: conv1.id } };
    },
  };

  const service = loadModule('src/services/chat.service.ts', {
    '@/services/apiClient': { ApiError, apiClient },
    '@/services/tokenStorage': { getToken: async () => token },
    '@/utils/chatTimeZone': tzUtils,
  });

  // 1 & 4: GET consent (default false)
  const initialConsent = await service.getChatConsent();
  assert.equal(initialConsent.aiProcessingConsent, false);
  assert.equal(initialConsent.healthDataConsent, false);

  // 2 & 3: PUT consent updates two independent permissions
  const aiOnly = await service.updateChatConsent({ aiProcessingConsent: true });
  assert.equal(aiOnly.aiProcessingConsent, true);
  assert.equal(aiOnly.healthDataConsent, false);
  assert.deepEqual(sent.at(-1).options.body, { aiProcessingConsent: true });

  const both = await service.updateChatConsent({ healthDataConsent: true });
  assert.equal(both.aiProcessingConsent, true);
  assert.equal(both.healthDataConsent, true);
  assert.deepEqual(sent.at(-1).options.body, { healthDataConsent: true });

  // 5 & 6: Create conversation & list conversations with cursor
  const createdConv = await service.createChatConversation({
    clientRequestId: 'conv-req-1',
    title: 'Dinh dưỡng hôm nay',
  });
  assert.equal(createdConv.id, conv1.id);

  const convPage = await service.listChatConversations({ limit: 10, cursor: 'cursor_conv_1' });
  assert.equal(convPage.conversations.length, 1);
  assert.equal(convPage.nextCursor, 'cursor_conv_2');
  assert.equal(sent.at(-1).url, '/chat/conversations?limit=10&cursor=cursor_conv_1');

  // 7: List messages with cursor
  const msgPage = await service.listChatMessages(conv1.id, { limit: 20, cursor: 'cursor_msg_1' });
  assert.equal(msgPage.messages.length, 2);
  assert.equal(msgPage.nextCursor, 'cursor_msg_older');

  // 8, 18, 19: Send message sends ONLY clientRequestId, content, context.timeZone — NEVER healthSnapshot or userId
  const extraInput = {
    clientRequestId: 'msg-req-1',
    content: '  Hôm nay tôi ăn bao nhiêu calo?  ',
    timeZone: 'Asia/Ho_Chi_Minh',
    userId: 'hacker-id',
    localDate: '2026-12-05',
    healthSnapshot: { calories: 9999, steps: 8888, sleep: 500 },
  };
  const sendRes = await service.sendChatMessage(conv1.id, extraInput);
  assert.equal(sendRes.status, 'completed');
  assert.deepEqual(sent.at(-1).options.body, {
    clientRequestId: 'msg-req-1',
    content: 'Hôm nay tôi ăn bao nhiêu calo?',
    context: {
      timeZone: 'Asia/Ho_Chi_Minh',
    },
  });
  assert.equal('userId' in sent.at(-1).options.body, false);
  assert.equal('healthSnapshot' in sent.at(-1).options.body, false);
  assert.equal('localDate' in sent.at(-1).options.body.context, false);

  // Supports HTTP 202 processing response without assistantMessage
  nextSendResult = { userMessage: { ...msgUser1, status: 'processing' }, assistantMessage: null, status: 'processing' };
  const processingRes = await service.sendChatMessage(conv1.id, {
    clientRequestId: 'msg-req-1',
    content: 'Protein là gì?',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  assert.equal(processingRes.status, 'processing');
  assert.equal(processingRes.assistantMessage, null);

  // Rejects invalid timezone on client before hitting network
  await assert.rejects(
    service.sendChatMessage(conv1.id, {
      clientRequestId: 'msg-bad-tz',
      content: 'Xin chào',
      timeZone: '+07:00',
    }),
    (err) => err.status === 400 && service.readChatErrorCode(err) === 'INVALID_TIMEZONE',
  );

  // 11: Delete conversation sends Idempotency-Key header and empty body
  const delRes = await service.deleteChatConversation(conv1.id, 'del-key-1');
  assert.equal(delRes.id, conv1.id);
  assert.equal(sent.at(-1).options.headers['Idempotency-Key'], 'del-key-1');
  assert.equal(sent.at(-1).options.body, undefined);

  // Stale session or missing token rejects before calling API
  const countBeforeBlock = sent.length;
  await assert.rejects(service.getChatConsent(() => false), { status: 401 });
  token = null;
  await assert.rejects(service.listChatConversations(), { status: 401 });
  assert.equal(sent.length, countBeforeBlock);
});

function createHookRuntime() {
  let index = 0;
  const slots = [];
  const effects = [];
  const changed = (before, after) =>
    !before || after.length !== before.length || after.some((value, i) => !Object.is(before[i], value));

  return {
    react: {
      useRef(initial) {
        return (slots[index++] ??= { current: initial });
      },
      useState(initial) {
        const slot = (slots[index++] ??= {
          value: typeof initial === 'function' ? initial() : initial,
        });
        return [
          slot.value,
          (next) => {
            slot.value = typeof next === 'function' ? next(slot.value) : next;
          },
        ];
      },
      useCallback(fn, deps) {
        const slot = (slots[index++] ??= {});
        if (changed(slot.deps, deps)) Object.assign(slot, { deps, fn });
        return slot.fn;
      },
      useLayoutEffect(fn, deps) {
        const slot = (slots[index++] ??= {});
        if (changed(slot.deps, deps)) {
          slot.deps = deps;
          effects.push(() => {
            slot.cleanup?.();
            slot.cleanup = fn();
          });
        }
      },
    },
    render(fn) {
      index = 0;
      fn();
      for (const runEffect of effects.splice(0)) runEffect();
      index = 0;
      return fn();
    },
  };
}

const flushMicrotasks = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

test('useChatSession handles consent sync, pagination, double-tap protection, retry idempotency, HTTP 403/404/503/504, and account/guest isolation', async () => {
  const runtime = createHookRuntime();
  const apiCalls = [];
  let currentTimeZone = 'Asia/Ho_Chi_Minh';
  let consentDb = {
    aiProcessingConsent: false,
    healthDataConsent: false,
    policyVersion: 'chat-local-v1',
    revision: null,
  };
  let nextSendBehavior = () => ({
    userMessage: msgUser1,
    assistantMessage: msgAssistant1,
    status: 'completed',
  });
  let deferredAccountARead = null;

  const mockChatApi = {
    CHAT_INPUT_MAX_LENGTH: 300,
    readChatErrorCode: (err) => err?.data?.code ?? (err?.status === 401 ? 'UNAUTHORIZED' : null),
    getChatConsent: async () => {
      apiCalls.push(['getConsent']);
      return { ...consentDb };
    },
    updateChatConsent: async (patch) => {
      apiCalls.push(['updateConsent', patch]);
      consentDb = {
        ...consentDb,
        ...patch,
        revision: 'rev-' + apiCalls.length,
      };
      return { ...consentDb };
    },
    listChatConversations: async (opts) => {
      apiCalls.push(['listConversations', opts]);
      if (deferredAccountARead) return deferredAccountARead;
      if (opts?.cursor === 'cursor_conv_next') {
        return { conversations: [conv2], nextCursor: null };
      }
      return { conversations: [conv1], nextCursor: 'cursor_conv_next' };
    },
    createChatConversation: async (input) => {
      apiCalls.push(['createConversation', input]);
      return {
        id: '64a000000000000000000099',
        title: input.title ?? 'Hội thoại mới',
        lastMessageAt: '2026-12-05T05:00:00.000Z',
        createdAt: '2026-12-05T05:00:00.000Z',
        updatedAt: '2026-12-05T05:00:00.000Z',
      };
    },
    listChatMessages: async (convId, opts) => {
      apiCalls.push(['listMessages', convId, opts]);
      if (opts?.cursor === 'cursor_older') {
        return { messages: [msgOlderUser], nextCursor: null };
      }
      // Backend returns newest first (DESC)
      return { messages: [msgAssistant1, msgUser1], nextCursor: 'cursor_older' };
    },
    sendChatMessage: async (convId, input) => {
      apiCalls.push(['sendMessage', convId, input]);
      return nextSendBehavior(convId, input);
    },
    deleteChatConversation: async (convId, key) => {
      apiCalls.push(['deleteConversation', convId, key]);
      return { id: convId };
    },
  };

  const { useChatSession } = loadModule('src/hooks/useChatSession.ts', {
    react: runtime.react,
    '@/services/apiClient': { ApiError },
    '@/services/chat.service': mockChatApi,
    '@/utils/chatTimeZone': tzUtils,
  });

  const renderHook = (accountId) =>
    runtime.render(() =>
      useChatSession(accountId, {
        resolveTimeZone: () => currentTimeZone,
        slowThresholdMs: 60_000,
      }),
    );

  // 20. Guest mode (accountId = null) makes ZERO backend calls
  let state = renderHook(null);
  await flushMicrotasks();
  assert.equal(apiCalls.length, 0);
  assert.equal(state.consent, null);
  assert.deepEqual(state.conversations, []);

  // Mount Account A: loads consent (default false) and conversations
  state = renderHook('account-a');
  await flushMicrotasks();
  state = renderHook('account-a');
  assert.equal(state.consent.aiProcessingConsent, false);
  assert.equal(state.consent.healthDataConsent, false);
  assert.equal(state.conversations.length, 1);
  assert.equal(state.hasMoreConversations, true);

  // Cannot send message while aiProcessingConsent is false
  assert.equal(await state.sendMessage('Protein là gì?'), false);
  state = renderHook('account-a');
  assert.equal(state.error.kind, 'ai_consent_required');

  // Enable aiProcessingConsent ONLY -> PUT /consent followed by GET /consent sync
  await state.updateConsent({ aiProcessingConsent: true });
  state = renderHook('account-a');
  assert.equal(state.consent.aiProcessingConsent, true);
  assert.equal(state.consent.healthDataConsent, false);

  // 12. Pagination for conversations & messages (chronological ordering!)
  await state.loadMoreConversations();
  state = renderHook('account-a');
  assert.equal(state.conversations.length, 2);
  assert.equal(state.hasMoreConversations, false);

  await state.selectConversation(conv1.id);
  state = renderHook('account-a');
  // Reversed from DESC [assistant, user] to chronological ASC [user, assistant]
  assert.deepEqual(
    state.messages.map((m) => m.id),
    [msgUser1.id, msgAssistant1.id],
  );
  assert.equal(state.hasOlderMessages, true);

  await state.loadOlderMessages();
  state = renderHook('account-a');
  assert.deepEqual(
    state.messages.map((m) => m.id),
    [msgOlderUser.id, msgUser1.id, msgAssistant1.id],
  );
  assert.equal(state.hasOlderMessages, false);

  // 10. Double-tap protection on createConversation
  let releaseCreate;
  mockChatApi.createChatConversation = (input) => {
    apiCalls.push(['createConversation', input]);
    return new Promise((resolve) => {
      releaseCreate = () =>
        resolve({
          id: '64a000000000000000000099',
          title: 'Hội thoại mới',
          lastMessageAt: '2026-12-05T05:00:00.000Z',
          createdAt: '2026-12-05T05:00:00.000Z',
          updatedAt: '2026-12-05T05:00:00.000Z',
        });
    });
  };
  const createCountBefore = apiCalls.filter((c) => c[0] === 'createConversation').length;
  const p1 = state.createConversation();
  const p2 = state.createConversation(); // Rapid second tap ignored!
  releaseCreate();
  await Promise.all([p1, p2]);
  assert.equal(apiCalls.filter((c) => c[0] === 'createConversation').length, createCountBefore + 1);
  state = renderHook('account-a');
  assert.equal(state.activeConversationId, '64a000000000000000000099');
  assert.deepEqual(state.messages, []);

  // 18. Invalid device timezone blocks sending without faking server date
  currentTimeZone = null;
  assert.equal(await state.sendMessage('Hôm nay tôi ăn bao nhiêu calo?'), false);
  state = renderHook('account-a');
  assert.equal(state.error.kind, 'invalid_timezone');
  currentTimeZone = 'Asia/Ho_Chi_Minh';

  // 9, 10, 15, 16. Send fails with Network -> 503 Ollama unavailable -> 504 Timeout -> HTTP 202 -> 201 Success
  // ALL retries MUST preserve exact clientRequestId, content, and conversationId, and block concurrent double-taps!
  let releaseInflightSend;
  nextSendBehavior = () =>
    new Promise((_resolve, reject) => {
      releaseInflightSend = () => reject(new ApiError('Offline', 'network'));
    });

  const sendPromise1 = state.sendMessage('Hôm nay tôi ăn bao nhiêu calo?');
  const duplicateTapPromise = state.sendMessage('Hôm nay tôi ăn bao nhiêu calo?'); // Must be blocked while sending!
  assert.equal(await duplicateTapPromise, false);
  releaseInflightSend();
  assert.equal(await sendPromise1, false);

  state = renderHook('account-a');
  assert.equal(state.error.kind, 'network');
  assert.equal(state.error.retryable, true);
  assert.equal(state.messages.length, 1); // Optimistic/retryable user bubble (not duplicated!)
  const originalClientRequestId = state.pendingTurn.clientRequestId;
  const originalConvId = state.pendingTurn.conversationId;

  // Retry 1 -> HTTP 503 AI_PROVIDER_UNAVAILABLE
  nextSendBehavior = () => {
    throw new ApiError('Unavailable', 'http', {
      status: 503,
      data: { success: false, code: 'AI_PROVIDER_UNAVAILABLE', message: 'Unavailable' },
    });
  };
  assert.equal(await state.retryPendingTurn(), false);
  state = renderHook('account-a');
  assert.equal(state.error.kind, 'ollama_unavailable');
  assert.equal(state.pendingTurn.clientRequestId, originalClientRequestId);

  // Retry 2 -> HTTP 504 AI_TIMEOUT
  nextSendBehavior = () => {
    throw new ApiError('Timeout', 'http', {
      status: 504,
      data: { success: false, code: 'AI_TIMEOUT', message: 'Timeout' },
    });
  };
  assert.equal(await state.retryPendingTurn(), false);
  state = renderHook('account-a');
  assert.equal(state.error.kind, 'timeout');
  assert.equal(state.pendingTurn.clientRequestId, originalClientRequestId);

  // Retry 3 -> HTTP 202 processing (assistantMessage: null) -> must NOT duplicate user bubble!
  const persistedUserTurn = {
    id: '64b000000000000000000055',
    role: 'user',
    content: 'Hôm nay tôi ăn bao nhiêu calo?',
    clientRequestId: originalClientRequestId,
    status: 'processing',
    createdAt: '2026-12-05T05:01:00.000Z',
  };
  nextSendBehavior = () => ({
    userMessage: persistedUserTurn,
    assistantMessage: null,
    status: 'processing',
  });
  assert.equal(await state.retryPendingTurn(), false);
  state = renderHook('account-a');
  assert.equal(state.messages.length, 1);
  assert.equal(state.messages[0].id, persistedUserTurn.id);

  // Retry 4 -> HTTP 200/201 completed!
  const persistedAssistantTurn = {
    id: '64b000000000000000000056',
    role: 'assistant',
    content: 'Bạn chưa bật quyền đọc dữ liệu sức khỏe cá nhân.',
    replyToMessageId: persistedUserTurn.id,
    status: 'completed',
    createdAt: '2026-12-05T05:01:06.000Z',
  };
  nextSendBehavior = () => ({
    userMessage: { ...persistedUserTurn, status: 'completed' },
    assistantMessage: persistedAssistantTurn,
    status: 'completed',
  });
  assert.equal(await state.retryPendingTurn(), true);
  state = renderHook('account-a');
  assert.equal(state.pendingTurn, null);
  assert.equal(state.error, null);
  assert.equal(state.messages.length, 2);
  // Because healthDataConsent was false when asking a personal nutrition question, UI surfaces helper notice
  assert.equal(state.personalHealthHintVisible, true);

  // Verify ALL 5 send calls used the EXACT SAME clientRequestId, content, and conversationId
  const sendAttempts = apiCalls.filter((c) => c[0] === 'sendMessage');
  assert.equal(sendAttempts.length, 5);
  for (const [, cid, payload] of sendAttempts) {
    assert.equal(cid, originalConvId);
    assert.equal(payload.clientRequestId, originalClientRequestId);
    assert.equal(payload.content, 'Hôm nay tôi ăn bao nhiêu calo?');
  }

  // A brand-new message creates a DIFFERENT clientRequestId
  nextSendBehavior = (_cid, payload) => ({
    userMessage: {
      id: '64b000000000000000000077',
      role: 'user',
      content: payload.content,
      clientRequestId: payload.clientRequestId,
      status: 'completed',
      createdAt: '2026-12-05T05:02:00.000Z',
    },
    assistantMessage: {
      id: '64b000000000000000000078',
      role: 'assistant',
      content: 'Đi bộ giúp tăng cường sức khỏe tim mạch.',
      replyToMessageId: '64b000000000000000000077',
      status: 'completed',
      createdAt: '2026-12-05T05:02:03.000Z',
    },
    status: 'completed',
  });
  assert.equal(await state.sendMessage('Đi bộ có lợi ích gì?'), true);
  assert.notEqual(apiCalls.at(-1)[2].clientRequestId, originalClientRequestId);

  // 13 & 14. Handle HTTP 403 (HEALTH_DATA_CONSENT_REQUIRED) & HTTP 404 (CONVERSATION_NOT_FOUND)
  nextSendBehavior = () => {
    throw new ApiError('Health consent needed', 'http', {
      status: 403,
      data: { success: false, code: 'HEALTH_DATA_CONSENT_REQUIRED', message: 'Consent required' },
    });
  };
  state = renderHook('account-a');
  assert.equal(await state.sendMessage('Đêm qua tôi ngủ bao lâu?'), false);
  state = renderHook('account-a');
  assert.equal(state.error.kind, 'health_consent_required');

  nextSendBehavior = () => {
    throw new ApiError('Missing conversation', 'http', {
      status: 404,
      data: { success: false, code: 'CONVERSATION_NOT_FOUND', message: 'Not found' },
    });
  };
  assert.equal(await state.sendMessage('Câu hỏi trên hội thoại đã xóa'), false);
  state = renderHook('account-a');
  assert.equal(state.error.kind, 'not_found');
  assert.equal(state.activeConversationId, null);

  // 11. Delete conversation removes it from list and clears active state
  await state.selectConversation(conv1.id);
  state = renderHook('account-a');
  assert.equal(state.activeConversationId, conv1.id);
  assert.equal(await state.deleteConversation(conv1.id), true);
  state = renderHook('account-a');
  assert.equal(state.activeConversationId, null);
  assert.deepEqual(state.messages, []);
  assert.equal(state.conversations.some((c) => c.id === conv1.id), false);

  // 17. Account switch (account-a -> logout null -> account-b) wipes old chat history and ignores stale Account A responses
  let resolveStaleA;
  deferredAccountARead = new Promise((resolve) => {
    resolveStaleA = resolve;
  });
  void state.refreshConversations(); // Stale request started under account-a
  deferredAccountARead = null;

  // Logout
  state = renderHook(null);
  assert.deepEqual(state.conversations, []);
  assert.deepEqual(state.messages, []);
  assert.equal(state.consent, null);

  // Switch to Account B (fresh consent false, empty conversations)
  consentDb = {
    aiProcessingConsent: false,
    healthDataConsent: false,
    policyVersion: 'chat-local-v1',
    revision: null,
  };
  mockChatApi.listChatConversations = async () => ({ conversations: [], nextCursor: null });
  state = renderHook('account-b');
  await flushMicrotasks();

  // Late response from Account A resolves AFTER Account B is active -> MUST be ignored!
  resolveStaleA({ conversations: [conv1, conv2], nextCursor: null });
  await flushMicrotasks();
  state = renderHook('account-b');
  assert.deepEqual(state.conversations, []);
  assert.equal(state.consent.aiProcessingConsent, false);
});

test('Guest mode ChatScreen renders sign-in prompt without invoking useChatSession or Backend APIs', () => {
  let hookCalled = false;
  const createElement = (type, props, ...children) => ({ type, props: props ?? {}, children });
  const flatten = (node) =>
    Array.isArray(node)
      ? node.flatMap(flatten)
      : node && typeof node === 'object'
      ? [node, ...flatten(node.children)]
      : [];

  const ChatScreen = loadModule('src/app/(tabs)/chat.tsx', {
    react: { createElement, useEffect() {}, useRef: () => ({ current: null }), useState: (v) => [v, () => {}] },
    'react-native': {
      ActivityIndicator: 'ActivityIndicator',
      Alert: { alert() {} },
      KeyboardAvoidingView: 'KeyboardAvoidingView',
      Modal: 'Modal',
      Platform: { OS: 'android' },
      ScrollView: 'ScrollView',
      StyleSheet: { create: (s) => s },
      Text: 'Text',
      TextInput: 'TextInput',
      TouchableOpacity: 'TouchableOpacity',
      View: 'View',
    },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    'expo-router': { useRouter: () => ({ push() {}, replace() {} }) },
    '@expo/vector-icons': { Ionicons: 'Ionicons' },
    '@/components/chat/ChatConsentCards': {
      ChatConsentGate: 'ChatConsentGate',
      ChatConsentModal: 'ChatConsentModal',
    },
    '@/components/chat/ChatMarkdown': { ChatMarkdown: 'ChatMarkdown' },
    '@/components/ui/Button': { Button: 'Button' },
    '@/context/AuthContext': {
      useAuth: () => ({ status: 'guest', authUser: null, logout: async () => {} }),
    },
    '@/hooks/useChatSession': {
      useChatSession: () => {
        hookCalled = true;
        throw new Error('Guest mode must not initialize authenticated chat session');
      },
    },
    '@/services/chat.service': { CHAT_INPUT_MAX_LENGTH: 300 },
    '@/theme/colors': { Colors: {} },
    '@/theme/shadows': { Shadows: {} },
    '@/theme/spacing': { BorderRadius: {}, Spacing: {} },
    '@/utils/chatTimeZone': tzUtils,
  }).default;

  const tree = ChatScreen();
  const rendered = flatten(tree.type(tree.props));
  assert.equal(hookCalled, false);
  assert.ok(
    rendered.some(
      (node) => node.type === 'Button' && node.props.title === 'Đăng nhập tài khoản',
    ),
  );
});
