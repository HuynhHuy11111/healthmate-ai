import { useHealth } from '@/context/HealthContext';
import { calculateProgressPercent, getBmiStatus } from '@/utils/calculators';

export const useHealthData = () => {
  const context = useHealth();
  const { user, nutrition, activity, sleep } = context;

  const calorieRemaining = Math.max(
    0,
    nutrition.targetCalories - nutrition.consumedCalories + nutrition.burnedCalories
  );

  const calorieProgressPct = calculateProgressPercent(
    nutrition.consumedCalories,
    nutrition.targetCalories
  );

  const stepProgressPct = calculateProgressPercent(
    activity.steps,
    activity.stepTarget
  );

  const activeMinutesProgressPct = calculateProgressPercent(
    activity.activeMinutes,
    activity.activeTargetMinutes
  );

  const waterProgressPct = calculateProgressPercent(
    nutrition.waterConsumedMl,
    nutrition.waterTargetMl
  );

  const sleepHours = Math.round((sleep.durationMinutes / 60) * 10) / 10;
  const sleepProgressPct = calculateProgressPercent(
    sleepHours,
    sleep.targetHours
  );

  const bmiData = user ? getBmiStatus(user.bmi) : null;

  return {
    ...context,
    calorieRemaining,
    calorieProgressPct,
    stepProgressPct,
    activeMinutesProgressPct,
    waterProgressPct,
    sleepHours,
    sleepProgressPct,
    bmiData,
  };
};
