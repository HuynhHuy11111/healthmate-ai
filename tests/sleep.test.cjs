const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

function load(file, imports = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function('require', 'exports', outputText)((name) => {
    assert.ok(Object.hasOwn(imports, name), 'Unexpected import ' + name);
    return imports[name];
  }, exports);
  return exports;
}

const date = '2026-11-30';
const record = {
  id: '64b000000000000000000001', startedAt: '2026-11-29T16:15:00.000Z',
  endedAt: '2026-11-29T23:45:00.000Z', timeZone: 'Asia/Ho_Chi_Minh',
  localDate: date, durationMinutes: 450, quality: 'good',
  createdAt: '2026-11-30T00:00:00.000Z', updatedAt: '2026-11-30T00:00:00.000Z',
};
const empty = { recordsCount: 0, totalSleepHours: 0, totalSleepMinutes: 0 };
const summary = { recordsCount: 1, totalSleepHours: 7.5, totalSleepMinutes: 450 };
const weekly = { days: Array.from({ length: 7 }, (_, i) => ({
  localDate: '2026-11-' + (24 + i), ...(i === 6 ? summary : empty),
})) };
const daily = { localDate: date, records: [record], summary };
const input = { startedAt: record.startedAt, endedAt: record.endedAt, timeZone: record.timeZone, clientRequestId: 'retry-sleep' };

class ApiError extends Error {
  constructor(message, kind, details = {}) {
    super(message);
    this.kind = kind;
    this.status = details.status;
  }
}

test('Sleep frontend service validates all six endpoint responses and preserves retry payload and errors', async () => {
  const sent = [];
  let token = 'mock-jwt';
  let error;
  let dailyResponse = daily;
  const makeRequest = (method) => async (url, options) => {
    sent.push({ method, url, ...options, body: JSON.parse(JSON.stringify(options.body ?? null)) });
    if (error) throw error;
    const data = url.includes('/daily') ? dailyResponse : url.includes('/weekly') ? weekly
      : method === 'delete' ? { id: record.id } : { record };
    return { success: true, message: 'ok', data };
  };
  const api = load('src/services/sleep.service.ts', {
    '@/services/apiClient': { ApiError, apiClient: Object.fromEntries(
      ['get', 'post', 'patch', 'delete'].map((method) => [method, makeRequest(method)]),
    ) },
    '@/services/tokenStorage': { getToken: async () => token },
  });
  assert.deepEqual(await api.getDailySleep(date), daily);
  assert.deepEqual(await api.getWeeklySleep(date), weekly);
  assert.deepEqual(await api.createSleepRecord(input), record);
  await api.createSleepRecord(input);
  assert.deepEqual(sent[2], sent[3]);
  assert.deepEqual(sent[2].body, input);
  assert.deepEqual(await api.getSleepRecordById(record.id), record);
  assert.deepEqual(await api.patchSleepRecord(record.id, { note: null }), record);
  assert.deepEqual(sent[5].body, { note: null });
  assert.deepEqual(await api.deleteSleepRecord(record.id), { id: record.id });
  assert.deepEqual(sent.map(({ method, url }) => [method, url]), [
    ['get', '/sleep/daily?date=' + date], ['get', '/sleep/weekly?date=' + date],
    ['post', '/sleep/records'], ['post', '/sleep/records'], ['get', '/sleep/records/' + record.id],
    ['patch', '/sleep/records/' + record.id], ['delete', '/sleep/records/' + record.id],
  ]);
  for (const status of [401, 404, 409]) {
    error = new ApiError('mock error', 'http', { status });
    await assert.rejects(api.getDailySleep(date), (err) => err === error);
  }
  error = new ApiError('offline', 'network');
  await assert.rejects(api.createSleepRecord(input), (err) => err === error);
  error = undefined;
  dailyResponse = { ...daily, localDate: '2026-11-29' };
  await assert.rejects(api.getDailySleep(date), { kind: 'invalid-response' });
  const count = sent.length;
  await assert.rejects(api.createSleepRecord(input, () => false), { status: 401 });
  token = null;
  await assert.rejects(api.getDailySleep(date), { status: 401 });
  assert.equal(sent.length, count);
});

function hookRuntime() {
  let index = 0;
  const slots = [];
  const effects = [];
  const changed = (before, after) => !before || after.some((value, i) => !Object.is(before[i], value));
  return {
    react: {
      useRef(initial) { return slots[index++] ??= { current: initial }; },
      useState(initial) {
        const slot = slots[index++] ??= { value: initial };
        return [slot.value, (value) => { slot.value = value; }];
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
    render(render) {
      index = 0;
      const value = render();
      for (const effect of effects.splice(0)) effect();
      return value;
    },
  };
}

test('Sleep context hook isolates dates and sessions, retries and refreshes after mutations', async () => {
  const runtime = hookRuntime();
  const requests = [];
  const deferred = (kind, arg) => new Promise((resolve, reject) => requests.push({ kind, arg, resolve, reject }));
  const { useSleepJournal } = load('src/hooks/useSleepJournal.ts', {
    react: runtime.react,
    '@/services/apiClient': { ApiError },
    '@/utils/nutritionDisplay': { nutritionLocalDate: () => date },
    '@/services/sleep.service': {
      getDailySleep: (d) => deferred('daily', d), getWeeklySleep: (d) => deferred('weekly', d),
      createSleepRecord: (draft) => deferred('create', draft),
      patchSleepRecord: (id) => deferred('patch', id), deleteSleepRecord: (id) => deferred('delete', id),
    },
  });
  const render = (account) => runtime.render(() => useSleepJournal(account));
  const latest = () => requests.at(-1);
  const settle = async () => { await Promise.resolve(); await Promise.resolve(); };
  render('A');
  assert.deepEqual(requests.map(({ kind }) => kind), ['daily', 'weekly']);
  requests[0].resolve(daily);
  requests[1].resolve(weekly);
  await settle();
  assert.equal(render('A').todaySleepSummary.totalSleepMinutes, 450);
  const old = render('A').loadDailySleep('2026-11-29');
  const stale = latest();
  const next = render('A').loadDailySleep(date);
  latest().reject(new ApiError('mock unauthorized', 'http', { status: 401 }));
  await next;
  stale.resolve({ ...daily, localDate: '2026-11-29' });
  await old;
  assert.match(render('A').sleepError, /Phiên/);
  const retry = render('A').loadDailySleep(date);
  latest().resolve(daily);
  await retry;
  assert.equal(render('A').selectedSleepDate, date);
  for (const kind of ['create', 'patch', 'delete']) {
    const view = render('A');
    const mutate = () => kind === 'create' ? view.createSleepRecord(input)
      : kind === 'patch' ? view.updateSleepRecord(record.id, { note: null }) : view.deleteSleepRecord(record.id);
    if (kind === 'create') {
      const failed = mutate();
      assert.deepEqual(latest().arg, input);
      latest().reject(new ApiError('offline', 'network'));
      await assert.rejects(failed, { kind: 'network' });
    }
    const operation = mutate();
    assert.equal(latest().kind, kind);
    if (kind === 'create') assert.deepEqual(latest().arg, input);
    latest().resolve(record);
    await settle();
    assert.deepEqual(requests.slice(-2).map(({ kind }) => kind), ['daily', 'weekly']);
    requests.at(-2).resolve(daily);
    latest().resolve(weekly);
    await operation;
  }
  const saving = render('A').createSleepRecord(input);
  const oldMutation = latest();
  const reading = render('A').loadDailySleep(date);
  const oldRead = latest();
  assert.equal(render(null).sleepDaily, null);
  assert.equal(render('B').sleepDaily, null);
  const requestCount = requests.length;
  oldMutation.resolve(record);
  oldRead.resolve(daily);
  assert.equal(await saving, null);
  await reading;
  assert.equal(requests.length, requestCount);
  requests.at(-2).resolve({ localDate: date, records: [], summary: empty });
  latest().resolve({ days: [] });
  await settle();
  assert.equal(render('B').sleepDaily.summary.totalSleepMinutes, 0);
});

test('Sleep form derives overnight duration and rejects invalid wall times', () => {
  const { sleepInterval } = load('src/utils/sleepTime.ts');
  const interval = sleepInterval(date, '23:15', '06:45', 'Asia/Ho_Chi_Minh');
  assert.equal(interval.durationMinutes, 450);
  assert.equal(interval.startedAt, record.startedAt);
  assert.equal(interval.endedAt, record.endedAt);
  assert.equal(sleepInterval(date, '14:00', '15:30').durationMinutes, 90);
  assert.equal(sleepInterval('2026-02-30', '23:15', '06:45'), null);
  assert.equal(sleepInterval(date, '25:15', '06:45'), null);
  assert.equal(sleepInterval('2026-03-08', '01:15', '02:30', 'America/New_York'), null);
  assert.equal(sleepInterval('2026-03-08', '01:15', '03:30', 'America/New_York').durationMinutes, 75);
});
