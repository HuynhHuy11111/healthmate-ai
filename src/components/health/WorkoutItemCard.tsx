import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ActivityCalorieSource, ActivityRecord, WorkoutCategory, WorkoutRecord } from '@/types/activity';
import { Colors } from '@/theme/colors';
import { BorderRadius, Spacing } from '@/theme/spacing';
import { Shadows } from '@/theme/shadows';
import { displayTime } from '@/utils/nutritionDisplay';

interface WorkoutItemCardProps {
  workout: WorkoutRecord | ActivityRecord;
}

const calorieSources: Record<ActivityCalorieSource, string> = {
  estimated: 'Calo ước tính', manual: 'Calo nhập tay', device: 'Calo từ thiết bị',
};
const categoryLabels: Record<WorkoutCategory, string> = {
  cardio: 'Cardio', strength: 'Sức mạnh', flexibility: 'Linh hoạt', hiit: 'HIIT', sport: 'Thể thao',
};

export const WorkoutItemCard: React.FC<WorkoutItemCardProps> = ({ workout }) => {
  const record = 'startedAt' in workout ? workout : null;
  const getWorkoutIcon = (category: WorkoutRecord['category']) => {
    switch (category) {
      case 'cardio':
        return 'walk-outline';
      case 'strength':
        return 'barbell-outline';
      case 'flexibility':
        return 'body-outline';
      case 'hiit':
        return 'flame-outline';
      default:
        return 'fitness-outline';
    }
  };

  return (
    <View style={[styles.container, Shadows.card]}>
      <View style={styles.leftRow}>
        <View style={styles.iconCircle}>
          <Ionicons
            name={getWorkoutIcon(workout.category)}
            size={20}
            color={Colors.activity}
          />
        </View>

        <View style={styles.infoCol}>
          <Text style={styles.title}>{workout.title}</Text>
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>
              {'startedAt' in workout ? displayTime(workout.startedAt, workout.timeZone) : workout.time}
            </Text>
            <Text style={styles.dot}>•</Text>
            <Text style={styles.metaText}>{workout.durationMinutes} phút</Text>
            {(record ? workout.distanceKm !== undefined : !!workout.distanceKm) && (
              <>
                <Text style={styles.dot}>•</Text>
                <Text style={styles.metaText}>{workout.distanceKm} km</Text>
              </>
            )}
          </View>
          {record && <Text style={styles.metaText}>
            {[
              categoryLabels[record.category], calorieSources[record.calorieSource],
              record.steps === undefined ? null : `${record.steps} bước`,
              record.heartRateAvg === undefined ? null : `${record.heartRateAvg} bpm`,
            ].filter(Boolean).join(' · ')}
          </Text>}
        </View>
      </View>

      <View style={styles.rightBadge}>
        <Text style={styles.caloriesText}>+{workout.caloriesBurned}</Text>
        <Text style={styles.caloriesUnit}>kcal</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm + 2,
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    flex: 1,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.activityLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  metaText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  dot: {
    fontSize: 12,
    color: Colors.textTertiary,
    marginHorizontal: 4,
  },
  rightBadge: {
    alignItems: 'flex-end',
    backgroundColor: '#EAFAF1',
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: BorderRadius.lg,
  },
  caloriesText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.activity,
  },
  caloriesUnit: {
    fontSize: 10,
    fontWeight: '500',
    color: Colors.activity,
  },
});

