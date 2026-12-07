export const calculateBmi = (weightKg: number, heightCm: number): number => {
  if (heightCm <= 0) return 0;
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  return Math.round(bmi * 10) / 10;
};

export const getBmiStatus = (bmi: number): {
  status: 'Thiếu cân' | 'Bình thường' | 'Thừa cân' | 'Béo phì';
  color: string;
} => {
  // Chuẩn WHO cho người châu Á
  if (bmi < 18.5) return { status: 'Thiếu cân', color: '#3498DB' };
  if (bmi < 23.0) return { status: 'Bình thường', color: '#16A085' };
  if (bmi < 25.0) return { status: 'Thừa cân', color: '#F39C56' };
  return { status: 'Béo phì', color: '#E74C3C' };
};

export const calculateProgressPercent = (current: number, target: number): number => {
  if (target <= 0) return 0;
  const pct = (current / target) * 100;
  return Math.min(Math.round(pct), 100);
};

