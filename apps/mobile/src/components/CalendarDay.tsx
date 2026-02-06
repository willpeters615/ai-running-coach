import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { format, isToday, isSameDay } from 'date-fns';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight, WorkoutTypeConfig } from '../constants';
import { useUnits } from '../hooks/useUnits';
import type { PlanDay } from '@ai-running-coach/shared-types';

interface CalendarDayProps {
  date: Date;
  day?: PlanDay;
  isSelected: boolean;
  onPress: (date: Date, day?: PlanDay) => void;
  onLongPress?: (date: Date, day?: PlanDay) => void;
}

export function CalendarDay({ date, day, isSelected, onPress, onLongPress }: CalendarDayProps) {
  const { formatDistanceShort } = useUnits();
  const isCurrentDay = isToday(date);
  // Normalize workout type (handle variations like 'long-run' vs 'long_run')
  const normalizedType = day?.workoutType?.replace(/-/g, '_') || 'easy';
  const workoutConfig = day
    ? WorkoutTypeConfig[normalizedType as keyof typeof WorkoutTypeConfig] || WorkoutTypeConfig.easy
    : null;

  const isCompleted = day?.status === 'completed';
  const isPast = date < new Date() && !isCurrentDay;

  return (
    <TouchableOpacity
      style={[
        styles.container,
        isSelected && styles.selected,
        isCurrentDay && styles.today,
      ]}
      onPress={() => onPress(date, day)}
      onLongPress={() => onLongPress?.(date, day)}
      activeOpacity={0.7}
    >
      <Text
        style={[
          styles.dayNumber,
          isSelected && styles.dayNumberSelected,
          isCurrentDay && !isSelected && styles.dayNumberToday,
          isPast && !day && styles.dayNumberPast,
        ]}
      >
        {format(date, 'd')}
      </Text>

      {day && workoutConfig && (
        <View style={styles.workoutIndicator}>
          <View
            style={[
              styles.dot,
              { backgroundColor: workoutConfig.color },
              isCompleted && styles.dotCompleted,
            ]}
          >
            {isCompleted && (
              <Ionicons name="checkmark" size={8} color={Colors.textInverse} />
            )}
          </View>
        </View>
      )}

      {day && day.targetDistanceKm && (
        <Text style={styles.distanceText}>
          {formatDistanceShort(day.targetDistanceKm)}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    minHeight: 70,
    borderRadius: BorderRadius.md,
  },
  selected: {
    backgroundColor: Colors.primary,
  },
  today: {
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  dayNumber: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textPrimary,
  },
  dayNumberSelected: {
    color: Colors.textInverse,
  },
  dayNumberToday: {
    color: Colors.primary,
    fontWeight: FontWeight.bold,
  },
  dayNumberPast: {
    color: Colors.textTertiary,
  },
  workoutIndicator: {
    marginTop: Spacing.xs,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dotCompleted: {
    borderWidth: 2,
    borderColor: Colors.textInverse,
  },
  distanceText: {
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    marginTop: 2,
  },
});
