import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameMonth,
  isSameDay,
  isToday,
} from 'date-fns';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight, WorkoutTypeConfig } from '../constants';
import type { PlanDay } from '@ai-running-coach/shared-types';

interface MonthCalendarProps {
  selectedDate: Date;
  planDays: PlanDay[];
  onDateSelect: (date: Date, day?: PlanDay) => void;
  onMonthChange: (date: Date) => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function MonthCalendar({
  selectedDate,
  planDays,
  onDateSelect,
  onMonthChange,
}: MonthCalendarProps) {
  const monthStart = startOfMonth(selectedDate);
  const monthEnd = endOfMonth(selectedDate);
  const calendarStart = startOfWeek(monthStart);
  const calendarEnd = endOfWeek(monthEnd);

  const handlePrevMonth = () => {
    const newDate = subMonths(selectedDate, 1);
    onMonthChange(newDate);
  };

  const handleNextMonth = () => {
    const newDate = addMonths(selectedDate, 1);
    onMonthChange(newDate);
  };

  const getDayForDate = (date: Date): PlanDay | undefined => {
    const dateStr = format(date, 'yyyy-MM-dd');
    return planDays.find(day => day.date === dateStr);
  };

  // Generate all days to display in the month grid
  const days: Date[] = [];
  let currentDate = calendarStart;
  while (currentDate <= calendarEnd) {
    days.push(currentDate);
    currentDate = addDays(currentDate, 1);
  }

  return (
    <View style={styles.container}>
      {/* Month Navigation */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handlePrevMonth} style={styles.navButton}>
          <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>

        <Text style={styles.monthLabel}>{format(selectedDate, 'MMMM yyyy')}</Text>

        <TouchableOpacity onPress={handleNextMonth} style={styles.navButton}>
          <Ionicons name="chevron-forward" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
      </View>

      {/* Weekday Labels */}
      <View style={styles.weekdayLabels}>
        {WEEKDAY_LABELS.map((label, index) => (
          <View key={index} style={styles.weekdayLabelContainer}>
            <Text style={styles.weekdayLabel}>{label}</Text>
          </View>
        ))}
      </View>

      {/* Calendar Grid */}
      <View style={styles.daysGrid}>
        {days.map((date, index) => {
          const day = getDayForDate(date);
          const isSelected = isSameDay(date, selectedDate);
          const isCurrentDay = isToday(date);
          const isCurrentMonth = isSameMonth(date, selectedDate);

          // Normalize workout type
          const normalizedType = day?.workoutType?.replace(/-/g, '_') || 'easy';
          const workoutConfig = day
            ? WorkoutTypeConfig[normalizedType as keyof typeof WorkoutTypeConfig] || WorkoutTypeConfig.easy
            : null;

          const isCompleted = day?.status === 'completed';

          return (
            <TouchableOpacity
              key={index}
              style={[
                styles.dayCell,
                isSelected && styles.dayCellSelected,
                isCurrentDay && styles.dayCellToday,
                !isCurrentMonth && styles.dayCellOtherMonth,
              ]}
              onPress={() => onDateSelect(date, day)}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.dayNumber,
                  isSelected && styles.dayNumberSelected,
                  isCurrentDay && !isSelected && styles.dayNumberToday,
                  !isCurrentMonth && styles.dayNumberOtherMonth,
                ]}
              >
                {format(date, 'd')}
              </Text>

              {day && workoutConfig && (
                <View
                  style={[
                    styles.workoutDot,
                    { backgroundColor: workoutConfig.color },
                    isCompleted && styles.workoutDotCompleted,
                  ]}
                >
                  {isCompleted && (
                    <Ionicons name="checkmark" size={6} color={Colors.textInverse} />
                  )}
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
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
    marginBottom: Spacing.md,
  },
  navButton: {
    padding: Spacing.xs,
  },
  monthLabel: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  weekdayLabels: {
    flexDirection: 'row',
    marginBottom: Spacing.sm,
  },
  weekdayLabelContainer: {
    flex: 1,
    alignItems: 'center',
  },
  weekdayLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Colors.textTertiary,
    textTransform: 'uppercase',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  dayCellSelected: {
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.md,
  },
  dayCellToday: {
    borderWidth: 2,
    borderColor: Colors.primary,
    borderRadius: BorderRadius.md,
  },
  dayCellOtherMonth: {
    opacity: 0.3,
  },
  dayNumber: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.textPrimary,
  },
  dayNumberSelected: {
    color: Colors.textInverse,
    fontWeight: FontWeight.bold,
  },
  dayNumberToday: {
    color: Colors.primary,
    fontWeight: FontWeight.bold,
  },
  dayNumberOtherMonth: {
    color: Colors.textTertiary,
  },
  workoutDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    position: 'absolute',
    bottom: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  workoutDotCompleted: {
    borderWidth: 1,
    borderColor: Colors.textInverse,
  },
});
