import type { FoodItem } from '@/types/nutrition';

// USDA FoodData Central, SR Legacy. Each row represents 100 g of the food as described.
// The ID can be looked up at https://fdc.nal.usda.gov/food-search/
const foods: readonly [number, string, string, number, number, number, number, string][] = [
  [168878, 'Cơm trắng nấu chín', 'Cơm và ngũ cốc', 130, 2.69, 28.17, 0.28, 'gạo rice'],
  [171477, 'Ức gà nướng, bỏ da', 'Thịt và gia cầm', 165, 31.02, 0, 3.57, 'chicken thịt gà'],
  [175168, 'Cá hồi Đại Tây Dương nướng', 'Cá và hải sản', 206, 22.1, 0, 12.35, 'salmon'],
  [173424, 'Trứng gà luộc', 'Trứng', 155, 12.58, 1.12, 10.61, 'egg'],
  [169967, 'Bông cải xanh luộc', 'Rau củ', 35, 2.38, 7.18, 0.41, 'súp lơ broccoli'],
  [173944, 'Chuối tươi', 'Trái cây', 89, 1.09, 22.84, 0.33, 'banana'],
  [172217, 'Sữa bò nguyên kem', 'Sữa và chế phẩm từ sữa', 61, 3.15, 4.78, 3.27, 'milk đồ uống'],
  [172421, 'Đậu lăng luộc', 'Các loại đậu', 116, 9.02, 20.13, 0.38, 'lentils'],
  [171890, 'Cà phê đen pha, không đường', 'Đồ uống', 1, 0.12, 0, 0.02, 'coffee'],
  [174924, 'Bánh mì trắng đóng gói', 'Thức ăn chế biến sẵn', 266, 8.85, 49.42, 3.33, 'bread'],
];
export const foodCatalog = foods.map(([id, name, category, calories, proteinG, carbsG, fatG, keywords]) => ({
  id: `usda-${id}`, name, category, calories, proteinG, carbsG, fatG, keywords, servingSize: '100 g',
}));
const normalize = (text: string) => text.trim().toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
export function searchFoodCatalog(query: string): FoodItem[] {
  const terms = normalize(query).split(/\s+/);
  return foodCatalog.filter((item) => {
    const text = normalize(`${item.name} ${item.category} ${item.keywords}`);
    return terms.every((term) => text.includes(term));
  });
}
