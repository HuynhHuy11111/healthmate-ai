import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';

interface StepperIndicatorProps {
  currentStep: number;
  totalSteps: number;
  stepTitle?: string;
}

export const StepperIndicator: React.FC<StepperIndicatorProps> = ({
  currentStep,
  totalSteps,
  stepTitle,
}) => {
  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.stepCounterText}>
          Bước {currentStep} trên {totalSteps}
        </Text>
        {stepTitle && <Text style={styles.stepTitleText}>{stepTitle}</Text>}
      </View>

      <View style={styles.barsRow}>
        {Array.from({ length: totalSteps }).map((_, index) => {
          const stepNumber = index + 1;
          const isCompletedOrActive = stepNumber <= currentStep;
          return (
            <View
              key={index}
              style={[
                styles.barSegment,
                isCompletedOrActive ? styles.barActive : styles.barInactive,
              ]}
            />
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: Spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs + 2,
  },
  stepCounterText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  stepTitleText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  barsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  barSegment: {
    flex: 1,
    height: 6,
    borderRadius: BorderRadius.round,
  },
  barActive: {
    backgroundColor: Colors.primary,
  },
  barInactive: {
    backgroundColor: Colors.border,
  },
});

