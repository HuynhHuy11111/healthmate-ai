export const formatNumber = (num: number): string => {
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
};

export const formatCalories = (cal: number): string => {
  return `${formatNumber(Math.round(cal))} kcal`;
};

export const formatGrams = (g: number): string => {
  return `${Math.round(g)}g`;
};

export const formatMilliliters = (ml: number): string => {
  if (ml >= 1000) {
    return `${(ml / 1000).toFixed(1)} L`;
  }
  return `${ml} ml`;
};

export const formatDistance = (km: number): string => {
  return `${km.toFixed(1)} km`;
};

export const getDayOfWeekVietnamese = (date: Date = new Date()): string => {
  const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  return days[date.getDay()];
};

export const getFormattedCurrentDate = (): string => {
  const now = new Date();
  const dayName = getDayOfWeekVietnamese(now);
  const day = now.getDate();
  const month = now.getMonth() + 1;
  return `${dayName}, ${day} tháng ${month}`;
};

