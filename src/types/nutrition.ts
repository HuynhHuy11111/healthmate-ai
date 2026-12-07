export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface FoodItem {
  id: string;
  name: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  servingSize: string;
  category?: string;
}

export interface MealRecord {
  id: string;
  type: MealType;
  title: string;
  time: string;
  items: FoodItem[];
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  recommendedCalorieRange: string;
  completed: boolean;
}

export interface DailyNutrition {
  date: string;
  targetCalories: number;
  consumedCalories: number;
  burnedCalories: number;
  proteinTargetG: number;
  proteinCurrentG: number;
  carbsTargetG: number;
  carbsCurrentG: number;
  fatTargetG: number;
  fatCurrentG: number;
  waterTargetMl: number;
  waterConsumedMl: number;
  meals: MealRecord[];
}

export interface WaterLog {
  id: string;
  amountMl: number;
  time: string;
}

export type ServingMultiplier = 0.5 | 1 | 1.5 | 2;

export interface NutritionPerServing {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface NutritionItem {
  itemId: string;
  catalogFoodId?: string;
  name: string;
  servingSize: string;
  servingMultiplier: number;
  category?: string;
  nutritionPerServing: NutritionPerServing;
}

interface NutritionMealFields {
  type: MealType;
  title: string;
  occurredAt: string;
  timeZone: string;
  completed?: boolean;
  items?: NutritionItem[];
}

export interface CreateNutritionMealInput extends NutritionMealFields {
  clientRequestId?: string;
}

export type PatchNutritionMealInput = {
  [Key in keyof NutritionMealFields]-?:
    Required<Pick<NutritionMealFields, Key>> & Partial<Omit<NutritionMealFields, Key>>;
}[keyof NutritionMealFields];

export interface CreateNutritionWaterInput {
  occurredAt: string;
  timeZone: string;
  amountMl: number;
  clientRequestId?: string;
}

interface NutritionRecordMetadata {
  id: string;
  localDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface NutritionMeal extends Required<NutritionMealFields>, NutritionRecordMetadata {}

export interface NutritionWaterLog extends CreateNutritionWaterInput, NutritionRecordMetadata {}

export interface DailyNutritionSummary {
  caloriesConsumed: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterConsumedMl: number;
}

export interface DailyNutritionResponse {
  waterRevision: number;
  meals: NutritionMeal[];
  waterLogs: NutritionWaterLog[];
  summary: DailyNutritionSummary;
}

export interface UpdateNutritionWaterTotalInput {
  date: string;
  occurredAt: string;
  timeZone: string;
  waterConsumedMl: number;
  expectedRevision: number;
  clientRequestId: string;
}

export interface NutritionDeleteResult {
  id: string;
}

