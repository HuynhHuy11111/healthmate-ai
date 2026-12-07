export type TimeFilter = 'day' | 'week' | 'month';

export interface WeightDataPoint {
  label: string;
  weightKg: number;
}

export interface CalorieDataPoint {
  label: string;
  consumed: number;
  burned: number;
}

export interface ActivityDataPoint {
  label: string;
  steps: number;
  minutes: number;
}

export interface SleepDataPoint {
  label: string;
  hours: number;
}

export interface HealthStatistics {
  timeFilter: TimeFilter;
  weightTrend: WeightDataPoint[];
  calorieTrend: CalorieDataPoint[];
  activityTrend: ActivityDataPoint[];
  sleepTrend: SleepDataPoint[];
  summary: {
    avgCalories: number;
    avgSteps: number;
    avgSleepHours: number;
    currentWeight: number;
    weightChange: number;
  };
}

