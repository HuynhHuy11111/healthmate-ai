import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WaterQuickCard } from '@/components/health/WaterQuickCard';
import { Button } from '@/components/ui/Button';
import { useHealth } from '@/context/HealthContext';
import { Colors } from '@/theme/colors';
import { Spacing } from '@/theme/spacing';

export function WaterIntakeCard({ date, consumedMl, targetMl, disabled = false }: {
  date: string;
  consumedMl: number | null;
  targetMl: number;
  disabled?: boolean;
}) {
  const {
    waterTotalDraft, waterTotalSaving, waterTotalError, selectWaterTotal, saveWaterTotal,
  } = useHealth();

  if (consumedMl === null || targetMl <= 0) return null;
  const draft = waterTotalDraft?.date === date ? waterTotalDraft : null;
  const locked = disabled || waterTotalSaving;
  return (
    <View style={styles.container}>
      <View pointerEvents={locked ? 'none' : 'auto'}>
        <WaterQuickCard consumedMl={consumedMl} targetMl={targetMl}
          selectedTotalMl={draft?.amountMl ?? consumedMl}
          onSetWater={(amount) => selectWaterTotal(date, amount)} />
      </View>
      {waterTotalError?.date === date && <Text style={styles.error}>{waterTotalError.message}</Text>}
      <Button title="Lưu lượng nước" onPress={() => { void saveWaterTotal(date); }}
        loading={waterTotalSaving} disabled={locked || !draft} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.sm },
  error: { color: Colors.textPrimary },
});
