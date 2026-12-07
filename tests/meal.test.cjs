const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

function load(file, imports = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React, esModuleInterop: true },
  });
  const exports = {};
  new Function('require', 'exports', outputText)((id) => imports[id], exports);
  return exports;
}
const display = load('src/utils/nutritionDisplay.ts');
const food = load('src/data/foodCatalog.ts');

test('Vietnamese catalog lookup works with accents, ingredients and empty results', () => {
  assert.equal(food.searchFoodCatalog('ỨC GÀ')[0].id, 'usda-171477');
  assert.equal(food.searchFoodCatalog('uc ga')[0].calories, 165);
  assert.equal(food.searchFoodCatalog('gao')[0].name, 'Cơm trắng nấu chín');
  assert.deepEqual(food.searchFoodCatalog('không có thực phẩm này'), []);
});

test('Meal nutrients scale at 50, 100, 150 and 200 grams and are summed before formatting', () => {
  const base = { calories: 165, proteinG: 31, carbsG: 0, fatG: 3.6 };
  for (const [grams, kcal, protein, fat] of [[50, 82.5, 15.5, 1.8], [100, 165, 31, 3.6],
    [150, 247.5, 46.5, 5.4], [200, 330, 62, 7.2]]) {
    const actual = display.itemNutrition({ nutritionPerServing: base, servingMultiplier: grams / 100 });
    assert.equal(actual.calories, kcal);
    assert.equal(actual.proteinG, protein);
    assert.equal(actual.carbsG, 0);
    assert.ok(Math.abs(actual.fatG - fat) < 1e-12);
  }
  const item = { name: 'Fixture', itemId: 'a', servingSize: '100 g', nutritionPerServing: base, servingMultiplier: 0.75 };
  const card = display.toMealCard({ id: 'test', type: 'breakfast', completed: true, title: 'Breakfast',
    timeZone: 'Asia/Ho_Chi_Minh', occurredAt: '2026-11-29T23:00:00.000Z', items: [item, { ...item, itemId: 'b' }] });
  assert.equal(card.totalCalories, 247.5);
  assert.equal(card.items[0].servingSize, '75 g');
  assert.equal(display.servingBasis('1 phần').amount, 1);
  assert.equal(display.servingBasis('200 ml').unit, 'phần');
});

test('Two-item dinner fixture preserves every item and totals 295 kcal', () => {
  const rice = { itemId: 'rice', catalogFoodId: 'usda-168878', name: 'Cơm trắng nấu chín',
    servingSize: '100 g', servingMultiplier: 1, category: 'Cơm và ngũ cốc',
    nutritionPerServing: { calories: 130, proteinG: 2.69, carbsG: 28.17, fatG: 0.28 } };
  const chicken = { itemId: 'chicken', catalogFoodId: 'usda-171477', name: 'Ức gà nướng, bỏ da',
    servingSize: '100 g', servingMultiplier: 1, category: 'Thịt và gia cầm',
    nutritionPerServing: { calories: 165, proteinG: 31.02, carbsG: 0, fatG: 3.57 } };
  const total = display.sumNutrition([rice, chicken]);
  assert.deepEqual(total, { calories: 295, proteinG: 33.71, carbsG: 28.17, fatG: 3.85 });
  const card = display.toMealCard({ id: '64b000000000000000000001', type: 'dinner', completed: true,
    title: 'Bữa tối', localDate: '2026-12-05', timeZone: 'Asia/Ho_Chi_Minh',
    occurredAt: '2026-12-05T05:00:00.000Z', createdAt: '2026-12-05T05:00:00.000Z',
    updatedAt: '2026-12-05T05:00:00.000Z', items: [rice, chicken] });
  assert.equal(card.items.length, 2);
  assert.equal(card.totalCalories, 295);
  assert.equal(card.totalProteinG, 33.71);
  assert.equal(card.totalCarbsG, 28.17);
  assert.equal(card.totalFatG, 3.85);
});

test('Custom nutrition input requires explicit finite numbers and supports decimal commas', () => {
  const { readFoodNumber } = load('src/components/health/MealEditor.tsx', {
    react: {},
    'react-native': { StyleSheet: { create: (styles) => styles } },
    '@/theme/colors': { Colors: {} }, '@/theme/spacing': { Spacing: {}, BorderRadius: {} },
  });
  assert.equal(readFoodNumber('0'), 0);
  assert.equal(readFoodNumber('3,6'), 3.6);
  for (const invalid of ['', '-1', 'NaN', 'Infinity', '200 ml', '0x10']) assert.equal(readFoodNumber(invalid), null);
});

test('Nutrition service accepts fractional Daily totals and blocks a stale Meal write after token lookup', async () => {
  const date = '2026-11-30';
  const stamp = '2026-11-29T23:00:00.000Z';
  const item = { itemId: 'a', name: 'Chicken', servingSize: '100 g', servingMultiplier: 1.25,
    nutritionPerServing: { calories: 165, proteinG: 31, carbsG: 0, fatG: 3.6 } };
  const daily = { meals: [{ id: '64b000000000000000000001', type: 'breakfast', title: 'Breakfast', completed: true,
    localDate: date, timeZone: 'Asia/Ho_Chi_Minh', occurredAt: stamp, createdAt: stamp, updatedAt: stamp, items: [item] }],
  waterLogs: [], waterRevision: 0, summary: { caloriesConsumed: 206.25, proteinG: 38.75, carbsG: 0, fatG: 4.5, waterConsumedMl: 0 } };
  const api = load('src/services/nutrition.service.ts', {
    '@/services/apiClient': { ApiError: class extends Error {
      constructor(message, kind, details) { super(message); this.kind = kind; this.status = details?.status; }
    }, apiClient: {
      get: async () => ({ success: true, message: 'OK', data: daily }),
      post: async () => assert.fail('A stale session must not send a write'),
    } },
    '@/services/tokenStorage': { getToken: async () => 'test-token' },
  });
  assert.equal((await api.getDailyNutrition(date)).summary.caloriesConsumed, 206.25);
  await assert.rejects(api.createNutritionMeal({ items: [item] }, () => false), { status: 401 });
  await assert.rejects(api.getDailyNutrition('2026-11-29'), { kind: 'invalid-response' });
});
