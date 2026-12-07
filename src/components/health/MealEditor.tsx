import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { searchFoodCatalog } from '@/data/foodCatalog';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import type { FoodItem, MealType, NutritionItem, NutritionMeal, NutritionPerServing } from '@/types/nutrition';
import { formatNutritionNumber as number, itemNutrition, mealTitles, servingBasis, sumNutrition } from '@/utils/nutritionDisplay';

export type MealDraft = { type: MealType; title: string; items: NutritionItem[] };
const keys = ['calories', 'proteinG', 'carbsG', 'fatG'] as const;
const labels = ['Calo (kcal)', 'Đạm (g)', 'Tinh bột (g)', 'Chất béo (g)'];
export const readFoodNumber = (text: string) => {
  const raw = text.trim();
  const value = Number(raw.replace(',', '.'));
  return /^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw) && Number.isFinite(value) ? value : null;
};
const label = (n: NutritionPerServing) =>
  `${number(n.calories)} kcal · Đạm ${number(n.proteinG)} g · Tinh bột ${number(n.carbsG)} g · Béo ${number(n.fatG)} g`;

export function MealEditor({ meal, pending, date, defaultType, busy, retry, error, close, save }: {
  meal: NutritionMeal | null; pending?: Partial<MealDraft>; defaultType: MealType; busy: boolean; retry: boolean; error: string | null;
  date: string;
  close: () => void; save: (draft: MealDraft) => void;
}) {
  const initial = meal ?? pending;
  const [type, setType] = useState(initial?.type ?? defaultType);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [items, setItems] = useState(() => (initial?.items ?? []).map((item) => {
    const base = servingBasis(item.servingSize);
    return { item, initialQuantity: String(base.amount * item.servingMultiplier),
      quantity: String(base.amount * item.servingMultiplier) };
  }));
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<{ state: 'loading' | 'ready' | 'error'; foods: FoodItem[] }>({ state: 'loading', foods: [] });
  const [searchVersion, setSearchVersion] = useState(0);
  const [selected, setSelected] = useState<FoodItem | null>(null);
  const [quantity, setQuantity] = useState('100');
  const [custom, setCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [basis, setBasis] = useState<'100g' | 'grams' | 'serving'>('100g');
  const [baseQuantity, setBaseQuantity] = useState('100');
  const [nutrients, setNutrients] = useState(['', '', '', '']);
  const locked = busy || retry;

  useEffect(() => {
    const timer = setTimeout(() => {
      try { setSearch({ state: 'ready', foods: searchFoodCatalog(query) }); }
      catch { setSearch({ state: 'error', foods: [] }); }
    }, 120);
    return () => clearTimeout(timer);
  }, [query, searchVersion]);

  const scaled = (item: NutritionItem, text: string) => {
    const amount = readFoodNumber(text);
    if (amount === null || amount <= 0) return null;
    const multiplier = amount / servingBasis(item.servingSize).amount;
    const next = { ...item, servingMultiplier: multiplier };
    return multiplier > 0 && Number.isFinite(multiplier) && Object.values(itemNutrition(next)).every(Number.isFinite) ? next : null;
  };
  const baseGrams = basis === '100g' ? 100 : readFoodNumber(baseQuantity);
  const values = nutrients.map(readFoodNumber);
  const customFood = custom && customName.trim() && (basis === 'serving' || (baseGrams !== null && baseGrams > 0)) &&
    values.every((value): value is number => value !== null)
    ? { name: customName.trim(), servingSize: basis === 'serving' ? '1 phần' : `${baseGrams} g`,
      calories: values[0], proteinG: values[1], carbsG: values[2], fatG: values[3] } : null;
  const food = custom ? customFood : selected;
  const candidate = food ? scaled({
    itemId: '', name: food.name, servingSize: food.servingSize, servingMultiplier: 1,
    ...(selected && !custom ? { catalogFoodId: selected.id, category: selected.category } : {}),
    nutritionPerServing: { calories: food.calories, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG },
  }, quantity) : null;
  const update = items.map(({ item, initialQuantity, quantity: text }) =>
    initialQuantity === text ? item : scaled(item, text));
  const validItems = update.filter((item): item is NutritionItem => item !== null);
  const total = sumNutrition(validItems);
  const valid = validItems.length > 0 && validItems.length === items.length && Object.values(total).every(Number.isFinite);
  const formOpen = custom || !!selected;

  return <Modal visible transparent animationType="slide" onRequestClose={close}>
    <View style={styles.overlay}>
      <View style={styles.sheet}>
        <View style={styles.row}>
          <Text style={styles.title}>{meal ? 'Sửa bữa ăn' : 'Tạo bữa ăn'}</Text>
          <Button title="Đóng" size="sm" variant="outline" disabled={busy} onPress={close} />
        </View>
        <Text style={styles.caption}>Ngày ghi nhận: {date}</Text>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <View style={styles.row}>
            {(Object.keys(mealTitles) as MealType[]).map((key) =>
              <Button key={key} title={mealTitles[key]} variant={type === key ? 'primary' : 'outline'}
                size="sm" disabled={locked} onPress={() => setType(key)} />)}
          </View>
          <Input label="Tên bữa ăn" placeholder={mealTitles[type]} value={title} onChangeText={setTitle} editable={!locked} />
          {items.map(({ item, quantity: text }, index) => <View key={item.itemId} style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.heading}>{item.name}</Text>
              <Button title="Bỏ món" size="sm" variant="outline" disabled={locked}
                onPress={() => setItems((prior) => prior.filter((_, i) => i !== index))} />
            </View>
            <Input label={`Lượng thực tế (${servingBasis(item.servingSize).unit})`} value={text}
              keyboardType="decimal-pad" editable={!locked}
              onChangeText={(next) => setItems((prior) => prior.map((entry, i) => i === index ? { ...entry, quantity: next } : entry))} />
            <Text style={styles.caption}>{update[index] ? label(itemNutrition(update[index])) : 'Nhập lượng hợp lệ lớn hơn 0.'}</Text>
          </View>)}
          <View style={styles.card}>
            <Text style={styles.heading}>Tổng dinh dưỡng bữa ăn</Text>
            <Text style={styles.caption}>{validItems.length === items.length ? label(total) : 'Có món chưa nhập lượng hợp lệ.'}</Text>
          </View>
          {!locked && <>
            <View style={styles.row}>
              <Text style={styles.heading}>Thêm thực phẩm</Text>
              <Button title={custom ? 'Tìm trong danh mục' : 'Tự nhập'} size="sm" variant="outline"
                onPress={() => {
                  setCustom(!custom);
                  setSelected(null);
                  setQuantity(!custom && basis === 'serving' ? '1' : !custom && basis === 'grams' ? baseQuantity : '100');
                }} />
            </View>
            {custom ? <>
              <Input label="Tên thực phẩm" value={customName} onChangeText={setCustomName} />
              <Text style={styles.heading}>Số liệu dinh dưỡng tính trên</Text>
              <View style={styles.row}>
                {([['100g', '100 g'], ['grams', 'Khẩu phần theo gram'], ['serving', '1 phần']] as const).map(([key, text]) =>
                  <Button key={key} title={text} size="sm" variant={basis === key ? 'primary' : 'outline'}
                    onPress={() => { setBasis(key); setQuantity(key === 'serving' ? '1' : key === '100g' ? '100' : baseQuantity); }} />)}
              </View>
              {basis === 'grams' && <Input label="Khối lượng khẩu phần chuẩn (g)" keyboardType="decimal-pad"
                value={baseQuantity} onChangeText={setBaseQuantity} />}
              {keys.map((key, index) => <Input key={key} label={labels[index]} keyboardType="decimal-pad"
                value={nutrients[index]} onChangeText={(text) => setNutrients((prev) => prev.map((value, i) => i === index ? text : value))} />)}
            </> : <>
              <Input label="Tìm thực phẩm hoặc nguyên liệu" value={query} onChangeText={(value) => {
                setSearch({ state: 'loading', foods: [] });
                setQuery(value);
              }} placeholder="Ví dụ: com trang, uc ga" />
              {search.state === 'loading' ? <Text style={styles.caption}>Đang tìm kiếm…</Text>
                : search.state === 'error' ? <View style={styles.row}>
                  <Text style={styles.error}>Không thể tải danh mục.</Text>
                  <Button title="Tìm lại" size="sm" onPress={() => {
                    setSearch({ state: 'loading', foods: [] });
                    setSearchVersion((n) => n + 1);
                  }} />
                </View>
                : !search.foods.length ? <Text style={styles.caption}>Không tìm thấy thực phẩm. Bạn có thể tự nhập.</Text>
                : search.foods.map((entry) => <View key={entry.id} style={styles.card}>
                  <Button title={entry.name} size="sm" variant={selected?.id === entry.id ? 'primary' : 'outline'}
                    onPress={() => { setSelected(entry); setQuantity('100'); }} />
                  <Text style={styles.caption}>{entry.category} · USDA · {entry.servingSize}</Text>
                  <Text style={styles.caption}>{label(entry)}</Text>
                </View>)}
            </>}
            {formOpen && <View style={styles.card}>
              {!!food && <Text style={styles.heading}>{food.name} · chuẩn {food.servingSize}</Text>}
              <Input label={`Lượng thực tế (${food ? servingBasis(food.servingSize).unit : basis === 'serving' ? 'phần' : 'g'})`}
                keyboardType="decimal-pad" value={quantity} onChangeText={setQuantity} />
              <Text style={styles.caption}>{candidate ? label(itemNutrition(candidate)) : 'Nhập đủ số liệu và lượng thực tế lớn hơn 0.'}</Text>
              <View style={styles.row}>
                <Button title="Thêm vào bữa" size="sm" disabled={!candidate} onPress={() => {
                  if (!candidate) return;
                  const item = { ...candidate, itemId: `item-${Date.now()}-${Math.random().toString(36).slice(2)}` };
                  setItems((prior) => [...prior, { item, initialQuantity: quantity, quantity }]);
                  setSelected(null);
                  setCustom(false);
                }} />
                <Button title="Hủy thêm món" size="sm" variant="outline"
                  onPress={() => { setSelected(null); setCustom(false); }} />
              </View>
            </View>}
          </>}
        </ScrollView>
        {error && <Text style={styles.error}>{error}</Text>}
        <Button title={retry ? 'Thử lưu lại' : 'Lưu bữa ăn'} loading={busy} disabled={busy || (!retry && (!valid || formOpen))}
          onPress={() => save({ type, title: title.trim() || mealTitles[type], items: validItems })} />
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay },
  sheet: { maxHeight: '93%', padding: Spacing.lg, gap: Spacing.sm, backgroundColor: Colors.card,
    borderTopLeftRadius: BorderRadius.xl, borderTopRightRadius: BorderRadius.xl },
  content: { gap: Spacing.sm, paddingVertical: Spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.xs },
  title: { flex: 1, fontWeight: '800', fontSize: 19, color: Colors.textPrimary },
  heading: { fontWeight: '700', color: Colors.textPrimary, flexShrink: 1 },
  card: { padding: Spacing.sm, gap: Spacing.xs, borderRadius: BorderRadius.md, backgroundColor: Colors.cardSubtle },
  caption: { color: Colors.textSecondary, fontSize: 12 },
  error: { color: Colors.error },
});
