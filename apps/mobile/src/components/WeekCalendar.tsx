import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  format,
  startOfWeek,
  endOfWeek,
  addDays,
  addWeeks,
  subWeeks,
  isSameDay,
} from 'date-fns';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight } from '../constants';
import { CalendarDay } from './CalendarDay';
import type { PlanDay } from '@ai-running-coach/shared-types';

interface WeekCalendarProps {
  selectedDate: Date;
  planDays: PlanDay[];
  onDateSelect: (date: Date, day?: PlanDay) => void;
  onWeekChange: (date: Date) => void;
  onDayLongPress?: (date: Date, day?: PlanDay) => void;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function WeekCalendar({
  selectedDate,
  planDays,
  onDateSelect,
  onWeekChange,
  onDayLongPress,
}: WeekCalendarProps) {
  const weekStart = startOfWeek(selectedDate, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(selectedDate, { weekStartsOn: 1 });

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const handlePrevWeek = () => {
    const newDate = subWeeks(selectedDate, 1);
    onWeekChange(newDate);
  };

  const handleNextWeek = () => {
    const newDate = addWeeks(selectedDate, 1);
    onWeekChange(newDate);
  };

  const getDayForDate = (date: Date): PlanDay | undefined => {
    const dateStr = format(date, 'yyyy-MM-dd');
    return planDays.find(day => day.date === dateStr);
  };

  return (
    <View style={styles.container}>
      {/* Week Navigation */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handlePrevWeek} style={styles.navButton}>
          <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>

        <Text style={styles.weekLabel}>
          {format(weekStart, 'MMM d')} - {format(weekEnd, 'MMM d, yyyy')}
        </Text>

        <TouchableOpacity onPress={handleNextWeek} style={styles.navButton}>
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

      {/* Calendar Days */}
      <View style={styles.daysRow}>
        {weekDays.map((date, index) => (
          <CalendarDay
            key={index}
            date={date}
            day={getDayForDate(date)}
            isSelected={isSameDay(date, selectedDate)}
            onPress={onDateSelect}
            onLongPress={onDayLongPress}
          />
        ))}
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
  weekLabel: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  weekdayLabels: {
    flexDirection: 'row',
    marginBottom: Spacing.xs,
  },
  weekdayLabelContainer: {
    flex: 1,
    alignItems: 'center',
  },
  weekdayLabel: {
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    fontWeight: FontWeight.medium,
  },
  daysRow: {
    flexDirection: 'row',
  },
});
