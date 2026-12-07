const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..');

function load(file, imports = {}) {
  const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function('require', 'exports', outputText)((name) => {
    assert.ok(Object.hasOwn(imports, name), 'Unexpected import ' + name + ' in ' + file);
    return imports[name];
  }, exports);
  return exports;
}

class ApiError extends Error {
  constructor(message, kind, details = {}) {
    super(message);
    this.kind = kind;
    this.status = details.status;
    this.data = details.data;
  }
}
const httpError = (status, code) =>
  new ApiError('http ' + status, 'http', { status, data: { success: false, message: 'x', code } });
const networkError = () => new ApiError('offline', 'network');

// ---------- In-memory fake Chat Backend (no network, no MongoDB) ----------
const hex = (n) => n.toString(16).padStart(24, '0');

function createFakeBackend() {
  let seq = 0;
  let clock = Date.parse('2026-12-01T00:00:00.000Z');
  const users = new Map();
  const calls = [];
  const failures = [];
  const state = { token: 'tok-A', gate: null, processingOnce: false };

  const userFor = (token) => {
    if (!users.has(token)) {
      users.set(token, {
        consent: { aiProcessingConsent: false, healthDataConsent: false, policyVersion: 'chat-local-v1', revision: null },
        conversations: [], messages: new Map(), convKeys: new Map(), msgKeys: new Map(),
      });
    }
    return users.get(token);
  };
  const tick = () => new Date((clock += 1000)).toISOString();
  const envelope = (data) => ({ success: true, message: 'Chat request completed', data });
  const fail = (status, code) => { throw httpError(status, code); };
  const makeMessage = (fields) => ({ id: hex(++seq), status: 'completed', createdAt: tick(), ...fields });

  async function handle(method, rawPath, options = {}) {
    calls.push({ method, path: rawPath, body: options.body, headers: options.headers, token: options.token });
    const index = failures.findIndex((f) => f.match(method, rawPath));
    if (index >= 0) throw failures.splice(index, 1)[0].error;
    const url = new URL(rawPath, 'http://fake');
    const u = userFor(options.token);
    const parts = url.pathname.split('/').filter(Boolean);
    const page = (items) => {
      const limit = Number(url.searchParams.get('limit') ?? 20);
      const cursor = url.searchParams.get('cursor');
      const offset = cursor ? Number(cursor.slice(1)) : 0;
      return { slice: items.slice(offset, offset + limit), nextCursor: offset + limit < items.length ? 'o' + (offset + limit) : null };
    };

    if (parts[1] === 'consent') {
      if (method === 'GET') return envelope({ consent: { ...u.consent } });
      const allowed = Object.keys(options.body).every((k) => k === 'aiProcessingConsent' || k === 'healthDataConsent');
      if (!allowed) fail(400, 'VALIDATION_ERROR');
      u.consent = { ...u.consent, ...options.body, revision: 'rev-' + (++seq) };
      return envelope({ consent: { ...u.consent } });
    }
    if (parts[1] !== 'conversations') fail(404, 'CHAT_ROUTE_NOT_FOUND');

    if (parts.length === 2) {
      if (method === 'GET') {
        const { slice, nextCursor } = page(u.conversations);
        return envelope({ conversations: slice, nextCursor });
      }
      const existingId = u.convKeys.get(options.body.clientRequestId);
      if (existingId) return envelope({ conversation: u.conversations.find((c) => c.id === existingId) });
      const stamp = tick();
      const conversation = { id: hex(++seq), title: options.body.title ?? 'Hội thoại mới', lastMessageAt: stamp, createdAt: stamp, updatedAt: stamp };
      u.conversations.unshift(conversation);
      u.messages.set(conversation.id, []);
      u.convKeys.set(options.body.clientRequestId, conversation.id);
      return envelope({ conversation });
    }

    const convId = parts[2];
    const conversation = u.conversations.find((c) => c.id === convId);
    if (!conversation) fail(404, 'CONVERSATION_NOT_FOUND');

    if (parts.length === 3 && method === 'DELETE') {
      if (!options.headers || !options.headers['Idempotency-Key']) fail(400, 'VALIDATION_ERROR');
      u.conversations = u.conversations.filter((c) => c.id !== convId);
      u.messages.delete(convId);
      return envelope({ id: convId });
    }

    const list = u.messages.get(convId);
    if (parts[3] === 'messages' && method === 'GET') {
      const { slice, nextCursor } = page([...list].reverse());
      return envelope({ messages: slice, nextCursor });
    }
    if (parts[3] === 'messages' && method === 'POST') {
      if (state.gate) await state.gate;
      const body = options.body;
      const unknown = Object.keys(body).filter((k) => !['clientRequestId', 'content', 'context'].includes(k));
      const ctxUnknown = Object.keys(body.context ?? {}).filter((k) => k !== 'timeZone');
      if (unknown.length || ctxUnknown.length) fail(400, 'VALIDATION_ERROR');
      if (!u.consent.aiProcessingConsent) fail(403, 'AI_CONSENT_REQUIRED');
      let key = u.msgKeys.get(body.clientRequestId);
      if (!key) {
        const userMessage = makeMessage({ role: 'user', content: body.content, clientRequestId: body.clientRequestId });
        list.push(userMessage);
        key = { userMessage, assistant: null };
        u.msgKeys.set(body.clientRequestId, key);
      }
      if (state.processingOnce) {
        state.processingOnce = false;
        return envelope({ userMessage: key.userMessage, assistantMessage: null, status: 'processing' });
      }
      if (!key.assistant) {
        key.assistant = makeMessage({ role: 'assistant', content: 'Trả lời: ' + body.content, replyToMessageId: key.userMessage.id });
        list.push(key.assistant);
        conversation.lastMessageAt = key.assistant.createdAt;
      }
      return envelope({ userMessage: key.userMessage, assistantMessage: key.assistant, status: 'completed' });
    }
    return fail(404, 'CHAT_ROUTE_NOT_FOUND');
  }

  const apiClient = {
    get: (p, o) => handle('GET', p, o),
    post: (p, o) => handle('POST', p, o),
    put: (p, o) => handle('PUT', p, o),
    delete: (p, o) => handle('DELETE', p, o),
  };
  const seed = (token, conversationCount, messageCount) => {
    const u = userFor(token);
    for (let i = 0; i < conversationCount; i++) {
      const stamp = tick();
      const conversation = { id: hex(++seq), title: 'Hội thoại ' + i, lastMessageAt: stamp, createdAt: stamp, updatedAt: stamp };
      u.conversations.unshift(conversation);
      u.messages.set(conversation.id, []);
    }
    const first = u.conversations[0];
    for (let i = 0; i < messageCount; i++) {
      u.messages.get(first.id).push(makeMessage({ role: i % 2 ? 'assistant' : 'user', content: 'm' + i,
        ...(i % 2 ? {} : { clientRequestId: 'seed-' + i }) }));
    }
    return first.id;
  };
  return { apiClient, calls, failures, state, seed, userFor };
}

function loadChatService(backend) {
  const timeZoneUtils = load('src/utils/chatTimeZone.ts');
  const service = load('src/services/chat.service.ts', {
    '@/services/apiClient': { ApiError, apiClient: backend.apiClient },
    '@/services/tokenStorage': { getToken: async () => backend.state.token },
    '@/utils/chatTimeZone': timeZoneUtils,
  });
  return { service, timeZoneUtils };
}

function hookRuntime() {
  let index = 0;
  const slots = [];
  const effects = [];
  const changed = (before, after) => !before || after.some((v, i) => !Object.is(before[i], v));
  return {
    react: {
      useRef(initial) { return slots[index++] ??= { current: initial }; },
      useState(initial) {
        const slot = slots[index++] ??= { value: initial };
        return [slot.value, (v) => { slot.value = typeof v === 'function' ? v(slot.value) : v; }];
      },
      useCallback(fn, deps) {
        const slot = slots[index++] ??= {};
        if (changed(slot.deps, deps)) Object.assign(slot, { deps, fn });
        return slot.fn;
      },
      useLayoutEffect(fn, deps) {
        const slot = slots[index++] ??= {};
        if (changed(slot.deps, deps)) {
          slot.deps = deps;
          effects.push(() => { slot.cleanup?.(); slot.cleanup = fn(); });
        }
      },
    },
    render(callback) {
      index = 0;
      const value = callback();
      for (const effect of effects.splice(0)) effect();
      return value;
    },
  };
}
const flush = async () => { for (let i = 0; i < 25; i++) await new Promise((r) => setImmediate(r)); };

function mountHook(options = {}) {
  const backend = createFakeBackend();
  const { service, timeZoneUtils } = loadChatService(backend);
  const runtime = hookRuntime();
  const hookModule = load('src/hooks/useChatSession.ts', {
    react: runtime.react,
    '@/services/apiClient': { ApiError },
    '@/services/chat.service': service,
    '@/utils/chatTimeZone': timeZoneUtils,
  });
  const hookOptions = { resolveTimeZone: () => 'Asia/Ho_Chi_Minh', slowThresholdMs: 60_000, ...options };
  const render = (account) => runtime.render(() => hookModule.useChatSession(account, hookOptions));
  return { backend, service, hookModule, render };
}
const posts = (backend, suffix) => backend.calls.filter((c) => c.method === 'POST' && c.path.endsWith(suffix));

async function enableAi(m, account = 'A') {
  m.render(account);
  await flush();
  await m.render(account).updateConsent({ aiProcessingConsent: true });
  await flush();
  return m.render(account);
}

test('[1-4] Consent: GET defaults false, PUT sends only the two flags, flags are independent', async () => {
  const backend = createFakeBackend();
  const { service } = loadChatService(backend);
  assert.deepEqual(await service.getChatConsent(),
    { aiProcessingConsent: false, healthDataConsent: false, policyVersion: 'chat-local-v1', revision: null });
  const aiOnly = await service.updateChatConsent({ aiProcessingConsent: true });
  assert.deepEqual([aiOnly.aiProcessingConsent, aiOnly.healthDataConsent], [true, false]);
  const both = await service.updateChatConsent({ healthDataConsent: true });
  assert.deepEqual([both.aiProcessingConsent, both.healthDataConsent], [true, true]);
  const noHealth = await service.updateChatConsent({ healthDataConsent: false });
  assert.deepEqual([noHealth.aiProcessingConsent, noHealth.healthDataConsent], [true, false]);
  const noAi = await service.updateChatConsent({ aiProcessingConsent: false });
  assert.equal(noAi.aiProcessingConsent, false);
  assert.deepEqual(backend.calls.filter((c) => c.method === 'PUT').map((c) => c.body), [
    { aiProcessingConsent: true }, { healthDataConsent: true }, { healthDataConsent: false }, { aiProcessingConsent: false },
  ]);
  await assert.rejects(service.updateChatConsent({}), { status: 400 });
  await assert.rejects(service.updateChatConsent({ userId: 'x', policyVersion: 'y' }), { status: 400 });
});

test('[1,2,4] Hook reads real consent, never auto-enables it, re-syncs from GET after each PUT', async () => {
  const m = mountHook();
  m.render('A');
  await flush();
  let view = m.render('A');
  assert.deepEqual([view.consent.aiProcessingConsent, view.consent.healthDataConsent], [false, false]);
  assert.equal(m.backend.calls.filter((c) => c.method === 'PUT').length, 0);
  const before = m.backend.calls.length;
  await view.updateConsent({ healthDataConsent: true });
  await flush();
  view = m.render('A');
  assert.deepEqual(m.backend.calls.slice(before).map((c) => c.method), ['PUT', 'GET']);
  assert.deepEqual([view.consent.aiProcessingConsent, view.consent.healthDataConsent], [false, true]);
  assert.equal(view.consent.revision, m.backend.userFor('tok-A').consent.revision);
});

test('[5,10] Create conversation: concurrent taps send once; retry after failure reuses clientRequestId', async () => {
  const m = mountHook();
  await enableAi(m);
  const view = m.render('A');
  const first = view.createConversation();
  const second = view.createConversation();
  assert.equal(await second, null);
  const created = await first;
  assert.ok(created.id);
  assert.equal(posts(m.backend, '/chat/conversations').length, 1);
  assert.equal(m.render('A').activeConversationId, created.id);

  m.backend.failures.push({ match: (method, p) => method === 'POST' && p === '/chat/conversations', error: networkError() });
  assert.equal(await m.render('A').createConversation(), null);
  assert.equal(m.render('A').error.kind, 'network');
  assert.ok(await m.render('A').createConversation());
  const convPosts = posts(m.backend, '/chat/conversations');
  assert.equal(convPosts.length, 3);
  assert.equal(convPosts[1].body.clientRequestId, convPosts[2].body.clientRequestId);
  assert.notEqual(convPosts[0].body.clientRequestId, convPosts[1].body.clientRequestId);
});

test('[6,7,8,18,19] Send + list + history; body has only content, clientRequestId, context.timeZone', async () => {
  const m = mountHook();
  await enableAi(m);
  assert.equal(await m.render('A').sendMessage('Hôm nay tôi ăn bao nhiêu calo?'), true);
  await flush();
  let view = m.render('A');
  assert.deepEqual(view.messages.map((x) => x.role), ['user', 'assistant']);
  assert.equal(view.messages[1].content, 'Trả lời: Hôm nay tôi ăn bao nhiêu calo?');
  assert.equal(view.pendingTurn, null);
  assert.equal(view.conversations.length, 1);

  const sent = posts(m.backend, '/messages');
  assert.equal(sent.length, 1);
  assert.deepEqual(Object.keys(sent[0].body).sort(), ['clientRequestId', 'content', 'context']);
  assert.deepEqual(sent[0].body.context, { timeZone: 'Asia/Ho_Chi_Minh' });
  assert.equal(JSON.stringify(sent[0].body).match(/userId|localDate|snapshot|steps|sleep/i), null);

  await view.selectConversation(view.activeConversationId);
  await flush();
  view = m.render('A');
  assert.deepEqual(view.messages.map((x) => x.role), ['user', 'assistant']);
  assert.ok(Date.parse(view.messages[0].createdAt) < Date.parse(view.messages[1].createdAt));
});

test('[9,10] Retry after network failure keeps ids and content, creates no duplicates, blocks double tap', async () => {
  const m = mountHook();
  await enableAi(m);
  m.backend.failures.push({ match: (method, p) => method === 'POST' && p.endsWith('/messages'), error: networkError() });
  assert.equal(await m.render('A').sendMessage('Đêm qua tôi ngủ bao nhiêu tiếng?'), false);
  await flush();
  let view = m.render('A');
  assert.equal(view.error.kind, 'network');
  assert.ok(view.pendingTurn.conversationId);
  assert.equal(view.messages.at(-1).status, 'retryable_failed');

  const retry1 = view.retryPendingTurn();
  const retry2 = view.retryPendingTurn();
  assert.equal(await retry2, false);
  assert.equal(await retry1, true);
  await flush();
  view = m.render('A');
  assert.equal(posts(m.backend, '/chat/conversations').length, 1);
  const sent = posts(m.backend, '/messages');
  assert.equal(sent.length, 2);
  assert.equal(sent[0].body.clientRequestId, sent[1].body.clientRequestId);
  assert.equal(sent[0].body.content, sent[1].body.content);
  assert.equal(sent[0].path, sent[1].path);
  assert.deepEqual(view.messages.map((x) => x.role), ['user', 'assistant']);

  await view.sendMessage('Câu hỏi khác');
  assert.notEqual(posts(m.backend, '/messages')[2].body.clientRequestId, sent[0].body.clientRequestId);

  const a = m.render('A').sendMessage('Nhấn hai lần');
  const b = m.render('A').sendMessage('Nhấn hai lần');
  assert.equal(await b, false);
  await a;
  assert.equal(posts(m.backend, '/messages').length, 4);
});

test('[9] HTTP 202 processing keeps the same request id on retry and never duplicates messages', async () => {
  const m = mountHook();
  await enableAi(m);
  m.backend.state.processingOnce = true;
  assert.equal(await m.render('A').sendMessage('Câu hỏi dài'), false);
  await flush();
  let view = m.render('A');
  assert.equal(view.pendingTurn.processingOnServer, true);
  assert.equal(view.error.kind, 'busy');
  assert.equal(await view.retryPendingTurn(), true);
  await flush();
  view = m.render('A');
  const sent = posts(m.backend, '/messages');
  assert.equal(sent[0].body.clientRequestId, sent[1].body.clientRequestId);
  assert.deepEqual(view.messages.map((x) => x.role), ['user', 'assistant']);
});

test('[11] Delete uses Idempotency-Key, reuses it on retry and clears list and open thread', async () => {
  const m = mountHook();
  const convId = m.backend.seed('tok-A', 2, 4);
  await enableAi(m);
  let view = m.render('A');
  await view.selectConversation(convId);
  await flush();
  view = m.render('A');
  assert.equal(view.messages.length, 4);

  m.backend.failures.push({ match: (method) => method === 'DELETE', error: networkError() });
  assert.equal(await view.deleteConversation(convId), false);
  assert.equal(m.render('A').error.kind, 'network');
  assert.equal(await m.render('A').deleteConversation(convId), true);
  await flush();
  view = m.render('A');
  const deletes = m.backend.calls.filter((c) => c.method === 'DELETE');
  assert.equal(deletes.length, 2);
  assert.ok(deletes[0].headers['Idempotency-Key']);
  assert.equal(deletes[0].headers['Idempotency-Key'], deletes[1].headers['Idempotency-Key']);
  assert.equal(view.conversations.some((c) => c.id === convId), false);
  assert.equal(view.activeConversationId, null);
  assert.deepEqual(view.messages, []);
});

test('[12] Cursor pagination of conversations and older messages keeps order, no duplicates', async () => {
  const m = mountHook();
  const convId = m.backend.seed('tok-A', 25, 45);
  await enableAi(m);
  let view = m.render('A');
  assert.equal(view.conversations.length, 20);
  assert.equal(view.hasMoreConversations, true);
  await view.loadMoreConversations();
  await flush();
  view = m.render('A');
  assert.equal(view.conversations.length, 25);
  assert.equal(new Set(view.conversations.map((c) => c.id)).size, 25);
  assert.equal(view.hasMoreConversations, false);

  await view.selectConversation(convId);
  await flush();
  view = m.render('A');
  assert.equal(view.messages.length, 20);
  assert.equal(view.messages.at(-1).content, 'm44');
  assert.equal(await view.loadOlderMessages(), true);
  await flush();
  assert.equal(await m.render('A').loadOlderMessages(), true);
  await flush();
  view = m.render('A');
  assert.equal(view.hasOlderMessages, false);
  assert.deepEqual(view.messages.map((x) => x.content), Array.from({ length: 45 }, (_, i) => 'm' + i));
});

test('[13-16] HTTP 403, 404, 503 and 504 map to distinct Vietnamese states and retry rules', async () => {
  const m = mountHook();
  const classify = m.hookModule.classifyChatError;
  assert.equal(classify(httpError(403, 'AI_CONSENT_REQUIRED')).kind, 'ai_consent_required');
  assert.equal(classify(httpError(403, 'HEALTH_DATA_CONSENT_REQUIRED')).kind, 'health_consent_required');
  assert.equal(classify(httpError(404, 'CONVERSATION_NOT_FOUND')).kind, 'not_found');
  assert.equal(classify(httpError(503, 'AI_PROVIDER_UNAVAILABLE')).kind, 'ollama_unavailable');
  assert.equal(classify(httpError(503, 'CHAT_STORAGE_UNAVAILABLE')).kind, 'storage_unavailable');
  assert.equal(classify(httpError(504, 'AI_TIMEOUT')).kind, 'timeout');
  assert.equal(classify(httpError(401, 'UNAUTHORIZED')).kind, 'unauthorized');
  assert.equal(classify(networkError()).kind, 'network');
  assert.equal(classify(httpError(503, 'AI_PROVIDER_UNAVAILABLE')).retryable, true);
  assert.equal(classify(httpError(504, 'AI_TIMEOUT')).retryable, true);
  assert.equal(classify(httpError(403, 'AI_CONSENT_REQUIRED')).retryable, false);
  assert.match(classify(httpError(504, 'AI_TIMEOUT')).message, /[ăâêôơưđ]/);

  await enableAi(m);
  const failWith = (status, code) => m.backend.failures.push({
    match: (method, p) => method === 'POST' && p.endsWith('/messages'), error: httpError(status, code) });
  failWith(503, 'AI_PROVIDER_UNAVAILABLE');
  await m.render('A').sendMessage('Hỏi 1');
  assert.equal(m.render('A').error.kind, 'ollama_unavailable');
  assert.equal(m.render('A').pendingTurn.content, 'Hỏi 1');
  failWith(504, 'AI_TIMEOUT');
  await m.render('A').retryPendingTurn();
  assert.equal(m.render('A').error.kind, 'timeout');
  assert.equal(await m.render('A').retryPendingTurn(), true);
  assert.equal(new Set(posts(m.backend, '/messages').map((c) => c.body.clientRequestId)).size, 1);

  failWith(403, 'HEALTH_DATA_CONSENT_REQUIRED');
  await m.render('A').sendMessage('Hôm nay tôi ăn gì?');
  assert.equal(m.render('A').error.kind, 'health_consent_required');
  assert.equal(m.render('A').personalHealthHintVisible, true);
  assert.equal(m.render('A').pendingTurn, null);

  failWith(404, 'CONVERSATION_NOT_FOUND');
  await m.render('A').sendMessage('Hỏi sau');
  assert.equal(m.render('A').error.kind, 'not_found');
  assert.equal(m.render('A').activeConversationId, null);
});

test('Personal question without health consent shows a hint, never auto-enables or auto-resends; revocation is re-synced', async () => {
  const m = mountHook();
  await enableAi(m);
  await m.render('A').sendMessage('Hôm nay tôi ăn bao nhiêu calo?');
  await flush();
  let view = m.render('A');
  assert.equal(view.personalHealthHintVisible, true);
  const sendCount = posts(m.backend, '/messages').length;
  assert.equal(m.backend.calls.filter((c) => c.method === 'PUT' && 'healthDataConsent' in c.body).length, 0);

  await view.updateConsent({ healthDataConsent: true });
  await flush();
  view = m.render('A');
  assert.equal(view.consent.healthDataConsent, true);
  assert.equal(view.personalHealthHintVisible, false);
  assert.equal(posts(m.backend, '/messages').length, sendCount);

  await view.updateConsent({ healthDataConsent: false });
  await flush();
  assert.deepEqual([m.render('A').consent.aiProcessingConsent, m.render('A').consent.healthDataConsent], [true, false]);
  await m.render('A').updateConsent({ aiProcessingConsent: false });
  await flush();
  const blocked = m.render('A');
  assert.equal(blocked.consent.aiProcessingConsent, false);
  assert.equal(await blocked.sendMessage('Không được gửi'), false);
  assert.equal(posts(m.backend, '/messages').length, sendCount);
  assert.equal(m.render('A').error.kind, 'ai_consent_required');
});

test('[17] Switching account or logging out clears old data and drops in-flight replies', async () => {
  const m = mountHook();
  m.backend.seed('tok-A', 2, 4);
  await enableAi(m);
  assert.equal(m.render('A').conversations.length, 2);

  let release;
  m.backend.state.gate = new Promise((resolve) => { release = resolve; });
  const inflight = m.render('A').sendMessage('Câu hỏi của A');
  await flush();

  m.backend.state.token = 'tok-B';
  m.render('B'); // layout effect clears old state; React re-renders synchronously before paint
  let view = m.render('B');
  assert.deepEqual(view.conversations, []);
  assert.deepEqual(view.messages, []);
  assert.equal(view.activeConversationId, null);
  assert.equal(view.pendingTurn, null);
  assert.equal(view.consent, null);

  release();
  m.backend.state.gate = null;
  await inflight;
  await flush();
  view = m.render('B');
  assert.deepEqual(view.messages, []);
  assert.deepEqual(view.conversations, []);
  assert.equal(view.consent.aiProcessingConsent, false);
  assert.ok(m.backend.calls.filter((c) => c.token === 'tok-B').every((c) => c.method === 'GET'));

  const calls = m.backend.calls.length;
  m.render(null);
  view = m.render(null);
  assert.deepEqual(view.conversations, []);
  assert.equal(view.consent, null);
  await flush();
  assert.equal(m.backend.calls.length, calls);
});

test('[18] Only valid IANA time zones are sent; otherwise no request is made', async () => {
  const utils = load('src/utils/chatTimeZone.ts');
  assert.equal(utils.isValidIanaTimeZone('Asia/Ho_Chi_Minh'), true);
  assert.equal(utils.isValidIanaTimeZone('UTC'), true);
  for (const bad of ['Mars/Olympus', '+07:00', '', 'x'.repeat(101), undefined, 7]) assert.equal(utils.isValidIanaTimeZone(bad), false);
  assert.equal(utils.resolveDeviceTimeZone(() => 'Asia/Ho_Chi_Minh'), 'Asia/Ho_Chi_Minh');
  assert.equal(utils.resolveDeviceTimeZone(() => undefined), null);
  assert.equal(utils.resolveDeviceTimeZone(() => { throw new Error('x'); }), null);

  const backend = createFakeBackend();
  const { service } = loadChatService(backend);
  await service.updateChatConsent({ aiProcessingConsent: true });
  const conv = await service.createChatConversation({ clientRequestId: 'c-1' });
  await assert.rejects(service.sendChatMessage(conv.id, { clientRequestId: 'k-1', content: 'x', timeZone: 'Mars/Olympus' }),
    (e) => e.status === 400 && e.data.code === 'INVALID_TIMEZONE');
  assert.equal(posts(backend, '/messages').length, 0);

  const m = mountHook({ resolveTimeZone: () => null });
  await enableAi(m);
  assert.equal(await m.render('A').sendMessage('Xin chào'), false);
  assert.equal(m.render('A').error.kind, 'invalid_timezone');
  assert.equal(posts(m.backend, '/messages').length, 0);
  assert.equal(posts(m.backend, '/chat/conversations').length, 0);
});

test('[19] Chat frontend never reads Nutrition/Activity/Sleep state and never sends health data', () => {
  const code = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\/\/.*$/gm, '');
  const sources = {
    hook: code('src/hooks/useChatSession.ts'),
    service: code('src/services/chat.service.ts'),
    screen: code('src/app/(tabs)/chat.tsx'),
  };
  for (const [name, source] of Object.entries(sources)) {
    assert.doesNotMatch(source, /useHealth|HealthContext|useHealthData|nutritionDaily|activityDaily|sleepDaily/, name);
    assert.doesNotMatch(source, /MockChatService|mockChat|mockAiService/, name);
  }
  assert.doesNotMatch(sources.service, /localDate|healthSnapshot|userId|AsyncStorage/);
});

test('[20] Guest mode makes no Chat API call and shows a login prompt', async () => {
  const m = mountHook();
  const view = m.render(null);
  await flush();
  assert.equal(await view.sendMessage('xin chào'), false);
  assert.equal(await view.createConversation(), null);
  assert.equal(m.backend.calls.length, 0);

  const screen = fs.readFileSync(path.join(ROOT, 'src/app/(tabs)/chat.tsx'), 'utf8');
  assert.match(screen, /status === 'guest'[\s\S]{0,80}GuestChatScreen/);
  const guestBlock = screen.slice(screen.indexOf('function GuestChatScreen'), screen.indexOf('function AuthenticatedChatScreen'));
  assert.match(guestBlock, /Đăng nhập/);
  assert.doesNotMatch(guestBlock, /useChatSession/);
});

test('Requests are validated before sending and malformed responses are rejected', async () => {
  const backend = createFakeBackend();
  const { service } = loadChatService(backend);
  await assert.rejects(service.listChatMessages('not-an-id'), { status: 400 });
  await assert.rejects(service.listChatConversations({ limit: 99 }), { status: 400 });
  await assert.rejects(service.listChatConversations({ cursor: 'bad cursor!' }), { status: 400 });
  await assert.rejects(service.deleteChatConversation(hex(1), ''), { status: 400 });
  await assert.rejects(service.createChatConversation({ clientRequestId: '' }), { status: 400 });
  assert.equal(backend.calls.length, 0);

  const bad = loadChatService({ apiClient: { get: async () => ({ ok: true }) }, state: backend.state }).service;
  await assert.rejects(bad.getChatConsent(), { kind: 'invalid-response' });
  backend.state.token = null;
  await assert.rejects(service.getChatConsent(), { status: 401 });
});
