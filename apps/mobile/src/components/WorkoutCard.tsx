import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight, WorkoutTypeConfig } from '../constants';
import { useUnits } from '../hooks/useUnits';
import type { PlanDay, WorkoutType } from '@ai-running-coach/shared-types';

interface WorkoutCardProps {
  day: PlanDay;
  onPress?: () => void;
  onStartWorkout?: () => void;
  showStartButton?: boolean;
  style?: ViewStyle;
}

export function WorkoutCard({
  day,
  onPress,
  onStartWorkout,
  showStartButton = false,
  style,
}: WorkoutCardProps) {
  const { formatDistance } = useUnits();

  // Normalize workout type (handle variations like 'long-run' vs 'long_run')
  const normalizedType = day.workoutType?.replace(/-/g, '_') || 'easy';
  const workoutConfig = WorkoutTypeConfig[normalizedType as keyof typeof WorkoutTypeConfig] || WorkoutTypeConfig.easy;

  const formatDuration = (minutes: number | undefined) => {
    if (!minutes) return null;
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  };

  return (
    <TouchableOpacity
      style={[styles.container, style]}
      onPress={onPress}
      activeOpacity={onPress ? 0.7 : 1}
    >
      {/* Header with workout type badge */}
      <View style={styles.header}>
        <View style={[styles.typeBadge, { backgroundColor: workoutConfig.color + '20' }]}>
          <Ionicons
            name={workoutConfig.icon as any}
            size={16}
            color={workoutConfig.color}
          />
          <Text style={[styles.typeLabel, { color: workoutConfig.color }]}>
            {workoutConfig.label}
          </Text>
        </View>
        {day.status === 'completed' && (
          <View style={styles.completedBadge}>
            <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
          </View>
        )}
      </View>

      {/* Title and description */}
      <Text style={styles.title}>{day.title}</Text>
      {day.description && (
        <Text style={styles.description} numberOfLines={2}>
          {day.description}
        </Text>
      )}

      {/* Metrics row */}
      <View style={styles.metricsRow}>
        {day.targetDistanceKm && (
          <View style={styles.metric}>
            <Ionicons name="navigate-outline" size={16} color={Colors.textSecondary} />
            <Text style={styles.metricText}>{formatDistance(day.targetDistanceKm)}</Text>
          </View>
        )}
        {day.targetDurationMin && (
          <View style={styles.metric}>
            <Ionicons name="time-outline" size={16} color={Colors.textSecondary} />
            <Text style={styles.metricText}>{formatDuration(day.targetDurationMin)}</Text>
          </View>
        )}
      </View>

      {/* Start button */}
      {showStartButton && day.workoutType !== 'rest' && day.status !== 'completed' && (
        <TouchableOpacity
          style={[styles.startButton, { backgroundColor: workoutConfig.color }]}
          onPress={onStartWorkout}
        >
          <Ionicons name="play" size={20} color={Colors.textInverse} />
          <Text style={styles.startButtonText}>Start Workout</Text>
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    gap: Spacing.xs,
  },
  typeLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },
  completedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  description: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
    marginBottom: Spacing.md,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  metric: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  metricText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.md,
    gap: Spacing.sm,
  },
  startButtonText: {
    color: Colors.textInverse,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
  },
});
