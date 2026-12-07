import type { MealRecord, MealType, NutritionItem, NutritionMeal, NutritionPerServing } from '@/types/nutrition';

export const nutritionLocalDate = (date = new Date()): string =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-');

export const nutritionEventTime = (date: string) => {
  const now = new Date();
  return {
    occurredAt: (nutritionLocalDate(now) === date ? now : new Date(`${date}T12:00:00`)).toISOString(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
};

export const mealTitles: Record<MealType, string> = {
  breakfast: 'Bữa sáng', lunch: 'Bữa trưa', dinner: 'Bữa tối', snack: 'Bữa phụ',
};

export const displayTime = (occurredAt: string, timeZone?: string): string =>
  new Intl.DateTimeFormat('vi-VN', { timeZone, hour: '2-digit', minute: '2-digit' })
    .format(new Date(occurredAt));

export const formatNutritionGrams = (grams: number): string =>
  `${grams.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} g`;

export const formatNutritionWater = (ml: number): string =>
  `${ml.toLocaleString('vi-VN')} ml`;

export const formatNutritionNumber = (value: number): string =>
  value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

export function itemNutrition(item: NutritionItem): NutritionPerServing {
  const { calories, proteinG, carbsG, fatG } = item.nutritionPerServing;
  const n = item.servingMultiplier;
  return { calories: calories * n, proteinG: proteinG * n, carbsG: carbsG * n, fatG: fatG * n };
}
const normalizeNutritionNumber = (value: number): number =>
  Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;

export const sumNutrition = (items: NutritionItem[]) => {
  const total = items.reduce((total, item) => {
  const n = itemNutrition(item);
  return { calories: total.calories + n.calories, proteinG: total.proteinG + n.proteinG,
    carbsG: total.carbsG + n.carbsG, fatG: total.fatG + n.fatG };
  }, { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 });
  return {
    calories: normalizeNutritionNumber(total.calories),
    proteinG: normalizeNutritionNumber(total.proteinG),
    carbsG: normalizeNutritionNumber(total.carbsG),
    fatG: normalizeNutritionNumber(total.fatG),
  };
};

export const servingBasis = (size: string) => {
  const grams = Number(/^(\d+(?:\.\d+)?(?:e[+-]?\d+)?) g$/.exec(size)?.[1]);
  return Number.isFinite(grams) && grams > 0 ? { amount: grams, unit: 'g' } : { amount: 1, unit: 'phần' };
};

export const toMealCard = (meal: NutritionMeal): MealRecord => {
  const items = meal.items.map((item) => {
    const { amount, unit } = servingBasis(item.servingSize);
    return {
      id: item.itemId, name: item.name, servingSize: unit === 'g'
        ? `${formatNutritionNumber(amount * item.servingMultiplier)} g`
        : `${formatNutritionNumber(item.servingMultiplier)}× ${item.servingSize}`,
      ...itemNutrition(item),
    };
  });
  const total = sumNutrition(meal.items);
  return {
    id: meal.id, type: meal.type, title: meal.title, completed: meal.completed, items,
    time: displayTime(meal.occurredAt, meal.timeZone),
    recommendedCalorieRange: mealTitles[meal.type],
    totalCalories: total.calories, totalProteinG: total.proteinG, totalCarbsG: total.carbsG, totalFatG: total.fatG,
  };
};
