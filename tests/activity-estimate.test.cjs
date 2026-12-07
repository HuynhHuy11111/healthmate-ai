const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

function load(file, imports = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React, esModuleInterop: true,
    },
  });
  const exports = {};
  new Function('require', 'exports', outputText)((name) => {
    assert.ok(Object.hasOwn(imports, name), 'Unexpected import ' + name);
    return imports[name];
  }, exports);
  return exports;
}

const catalog = load('src/data/activityCatalog.ts');

test('Estimates use the activity rate and positive duration', () => {
  const estimate = catalog.estimateActivityCalories;
  assert.equal(estimate(10, 20), 200);
  assert.equal(estimate(10, 30), 300);
  for (const bad of [undefined, NaN, Infinity, -1, 0]) {
    assert.equal(estimate(10, bad), null);
    assert.equal(estimate(bad, 30), null);
  }
});

test('Catalog search is accent-insensitive and distance remains optional', () => {
  assert.equal(catalog.activityCatalog.length, 41);
  for (const [search, group, id] of [
    ['muay thai', 'martial', 'muay-thai'], ['boxing', 'martial', 'boxing'],
    ['cau long', 'individual', 'badminton'], ['chay bo', 'cardio', 'running'],
  ]) assert.ok(catalog.searchActivities(search, group).some((item) => item.id === id));
  assert.deepEqual(catalog.searchActivities('boxing', 'cardio'), []);
  assert.ok(catalog.searchActivities('chay bo')[0].distance);
  assert.ok(catalog.searchActivities('dap xe')[0].distance);
  assert.ok(!catalog.searchActivities('tap ta')[0].distance);
  assert.equal(catalog.parseActivityDistance('5'), 5);
  assert.equal(catalog.parseActivityDistance('10'), 10);
  assert.equal(catalog.parseActivityDistance('3,8'), 3.8);
  assert.equal(catalog.parseActivityDistance('0,5'), 0.5);
  assert.equal(catalog.parseActivityDistance(''), undefined);
  for (const bad of ['-5', 'NaN', 'Infinity', '0', '0x10', '5km']) {
    assert.equal(catalog.parseActivityDistance(bad), null);
  }
});

test('All sports and custom groups have increasing rates for the three intensities', () => {
  assert.deepEqual(catalog.activityIntensities, ['Nhẹ', 'Vừa', 'Mạnh']);
  for (const { rates } of [...catalog.activityCatalog, ...Object.values(catalog.activityGroupEstimates)]) {
    assert.ok(rates[0] > 0 && rates[0] < rates[1] && rates[1] < rates[2]);
  }
  for (const [id, optionIndex, minutes, expected] of [
    ['running', 0, 20, 140], ['running', 1, 20, 200], ['running', 2, 20, 280],
    ['swimming', 1, 30, 210], ['muay-thai', 2, 45, 563], ['weights', 1, 60, 300],
    ['yoga', 0, 30, 60],
  ]) {
    const sport = catalog.activityCatalog.find((sport) => sport.id === id);
    assert.equal(catalog.estimateActivityCalories(sport.rates[optionIndex], minutes), expected);
  }
});

test('Picker supports recent titles, custom group estimates and three intensity buttons', () => {
  const slots = [];
  let index = 0;
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState(initial) {
      const i = index++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], (value) => { slots[i] = value; }];
    },
  };
  const { ActivityCatalogPicker, initialActivityDraft } = load('src/components/health/ActivityCatalogPicker.tsx', {
    react,
    'react-native': { View: 'View', Text: 'Text', TouchableOpacity: 'Touchable', StyleSheet: { create: (x) => x } },
    '@expo/vector-icons': { Ionicons: 'Icon' },
    '@/components/ui/Button': { Button: 'Button' }, '@/components/ui/Input': { Input: 'Input' },
    '@/theme/colors': { Colors: {} }, '@/theme/spacing': { Spacing: {}, BorderRadius: {} },
    '@/data/activityCatalog': catalog,
  });
  let draft = initialActivityDraft;
  const render = () => {
    index = 0;
    return ActivityCatalogPicker({
      draft, change: (value) => { draft = value; }, disabled: false,
      recent: [{ title: 'Đạp cùng bạn', category: 'cardio', distanceKm: 10 }],
    });
  };
  function find(node, predicate) {
    if (Array.isArray(node)) return node.map((item) => find(item, predicate)).find(Boolean);
    if (!node || typeof node !== 'object') return undefined;
    return predicate(node) ? node : find(node.children, predicate);
  }
  const button = (title) => find(render(), (node) => node.props.title === title);
  const input = (label) => find(render(), (node) => node.props.label === label);
  const select = (name) => find(render(), (node) => node.type === 'Touchable' &&
    !!find(node.children, (child) => child.type === 'Text' && child.children.includes(name))).props.onPress();

  button('Đạp cùng bạn').props.onPress();
  assert.equal(draft.title, 'Đạp cùng bạn');
  assert.equal(draft.group, 'cardio');
  assert.equal(draft.distance, true);
  assert.equal(input('Tìm môn thể thao'), undefined);
  button('Có ghi quãng đường').props.onPress();
  assert.equal(draft.distance, false);
  button('Danh mục').props.onPress();
  input('Tìm môn thể thao').props.onChangeText('muay thai');
  select('Muay Thai');
  button('Mạnh').props.onPress();
  assert.equal(draft.sportId, 'muay-thai');
  assert.equal(draft.intensity, 2);
  assert.equal(draft.distance, false);
  button('Tự nhập môn').props.onPress();
  input('Tên hoạt động').props.onChangeText('Võ cổ truyền');
  button('Võ thuật').props.onPress();
  assert.equal(draft.title, 'Võ cổ truyền');
  assert.equal(draft.group, 'martial');
  assert.equal(draft.sportId, null);
});

test('Activity previews changes immediately, retries the same payload and shares totals with Dashboard', async () => {
  const today = '2026-11-30';
  const owner = 'test-owner';
  const slots = [];
  let index = 0;
  const createElement = (type, props, ...children) => ({ type, props: props ?? {}, children });
  const react = {
    createElement,
    useState(initial) {
      const i = index++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], (value) => { slots[i] = value; }];
    },
    useRef(current) { return slots[index++] ??= { current }; },
    useCallback: (fn) => fn, useLayoutEffect() {},
  };
  const flatten = (node) => Array.isArray(node) ? node.flatMap(flatten)
    : node && typeof node === 'object' ? [node, ...flatten(node.children)] : [];
  const summary = { steps: 0, caloriesBurned: 0, totalDurationMinutes: 0, totalDistanceKm: 0, activityCount: 0 };
  const requests = [];
  const noop = () => {};
  const profile = { dailyStepTarget: 5000, dailyCalorieTarget: 2000, dailyWaterTargetMl: 2000 };
  const context = {
    user: { name: 'Tester' },
    healthProfile: profile,
    activity: { workouts: [], activeMinutes: 0, steps: 0, stepTarget: 5000 },
    nutrition: {}, sleep: {},
    activityDaily: { summary, records: [], stepLog: null },
    activityLoadedDate: today, activityLoadedUserId: owner,
    activityWeekly: { days: [
      { localDate: '2026-11-29', steps: 0, caloriesBurned: 0 },
      { localDate: today, steps: 0, caloriesBurned: 0 },
    ] },
    activityWeeklyLoadedDate: today, activityWeeklyLoadedUserId: owner,
    nutritionDaily: { summary: { caloriesConsumed: 0, waterConsumedMl: 0 }, meals: [] },
    nutritionHasLoaded: true, nutritionLoadedUserId: owner, nutritionLoadedDate: today,
    refreshDailyActivity: noop, refreshWeeklyActivity: noop,
    createActivityRecord: async (input) => {
      requests.push({ ...input });
      if (requests.length === 1) throw Error('mock disconnected');
      Object.assign(summary, { caloriesBurned: input.caloriesBurned, totalDurationMinutes: input.durationMinutes,
        totalDistanceKm: input.distanceKm, activityCount: 1 });
      context.activity.activeMinutes = summary.totalDurationMinutes;
      return input;
    },
  };
  const raw = Object.fromEntries(['View', 'Text', 'ScrollView', 'TouchableOpacity', 'Modal', 'TextInput',
    'ActivityIndicator', 'RefreshControl'].map((name) => [name, name]));
  const imports = {
    react,
    'react-native': { ...raw, StyleSheet: { create: (s) => s }, Alert: {} },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    '@expo/vector-icons': { Ionicons: 'Icon' },
    'expo-router': { useRouter: () => ({ push: noop }), useFocusEffect: noop },
    '@/theme/colors': { Colors: {} }, '@/theme/spacing': { Spacing: {}, BorderRadius: {} },
    '@/theme/shadows': { Shadows: {} }, '@/hooks/useHealthData': { useHealthData: () => context },
    '@/data/mockActivity': { mockActivityOptions: [{ name: 'demo', caloriesPerMinute: 1 }] },
    '@/data/activityCatalog': catalog,
    '@/components/health/ActivityCatalogPicker': {
      ActivityCatalogPicker: 'Picker', initialActivityDraft: { sportId: null, intensity: 1, custom: false, distance: false },
    },
    '@/utils/formatters': { formatNumber: String, getFormattedCurrentDate: () => today },
    '@/utils/calculators': { calculateProgressPercent: () => 0 },
    '@/utils/nutritionDisplay': { toMealCard: (meal) => meal, formatNutritionWater: String,
      nutritionLocalDate: () => today, nutritionEventTime: () => ({
      occurredAt: today + 'T12:00:00.000Z', timeZone: 'UTC',
    }) },
    '@/context/AuthContext': { useAuth: () => ({ status: 'authenticated', authUser: { id: owner }, isGuest: false }) },
  };
  for (const component of ['SectionHeader', 'ProgressBar', 'Button', 'Avatar', 'Badge', 'StatCard']) {
    imports['@/components/ui/' + component] = { [component]: component };
  }
  for (const component of ['WorkoutItemCard', 'MealItemCard', 'AiInsightBanner', 'CalorieRingCard']) {
    imports['@/components/health/' + component] = { [component]: component };
  }
  const Activity = load('src/app/(tabs)/activity.tsx', imports).default;
  const render = () => {
    index = 0;
    const screen = Activity();
    return flatten(screen.type(screen.props));
  };
  const button = (title) => render().find((node) => node.type === 'Button' && node.props.title === title);
  button('+ Bài tập').props.onPress();
  const chooseRunning = (intensity) => render().find((node) => node.type === 'Picker').props.change({
    sportId: 'running', intensity, custom: false, distance: true,
  });
  chooseRunning(0);
  const setDistance = (value) => render().find((node) =>
    node.props.accessibilityLabel === 'Quãng đường di chuyển (km)').props.onChangeText(value);
  const hasPreview = (amount) => render().some((node) => node.type === 'Text' && node.children.includes(amount));
  const setDuration = (value) => render().find((node) =>
    node.type === 'TextInput' && node.props.keyboardType === 'numeric').props.onChangeText(value);
  setDuration('20');
  setDistance('2');
  assert.ok(hasPreview(140));
  chooseRunning(1);
  assert.ok(hasPreview(200));
  chooseRunning(2);
  assert.ok(hasPreview(280));
  setDistance('0,5');
  assert.ok(hasPreview(280));
  setDuration('30');
  assert.ok(hasPreview(420));
  button('Ghi nhận bài tập').props.onPress();
  await Promise.resolve();
  assert.equal(requests[0].title, 'Chạy bộ');
  assert.equal(requests[0].caloriesBurned, 420);
  assert.equal(requests[0].durationMinutes, 30);
  assert.equal(requests[0].distanceKm, 0.5);
  assert.equal(requests[0].calorieSource, 'estimated');
  button('Thử lưu lại').props.onPress();
  await Promise.resolve();
  assert.deepEqual(requests[1], requests[0]);
  assert.ok(render().some((node) => node.type === 'Text' && node.children.includes('420')));
  assert.ok(render().some((node) => node.type === 'Text' && node.children.includes(30)));
  assert.ok(render().some((node) => node.type === 'Text' && node.children.includes('0,5')));
  slots.length = 0;
  index = 0;
  const dashboard = flatten(load('src/app/(tabs)/index.tsx', imports).default());
  assert.equal(dashboard.find((node) => node.type === 'CalorieRingCard').props.burnedCalories, 420);
  const active = dashboard.find((node) => node.type === 'StatCard' && node.props.title === 'Vận động');
  assert.equal(active.props.value, 30);
  assert.match(active.props.target, /0,5 km/);
  slots.length = 0;
  const pastDay = render().find((node) => node.props.accessibilityLabel?.startsWith('Xem hoạt động ngày 2026-11-29'));
  pastDay.props.onPress();
  assert.ok(!render().some((node) => node.type === 'Text' && node.children.includes('420')));
});
