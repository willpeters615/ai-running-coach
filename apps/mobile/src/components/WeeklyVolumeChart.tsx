import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { format, subWeeks, startOfWeek } from 'date-fns';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight } from '../constants';

interface WeekData {
  week: string;
  planned: number;
  completed: number;
}

interface WeeklyVolumeChartProps {
  data: WeekData[];
  maxVolume?: number;
}

export function WeeklyVolumeChart({ data, maxVolume }: WeeklyVolumeChartProps) {
  const max = maxVolume || Math.max(...data.map(d => Math.max(d.planned, d.completed)), 1);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Weekly Volume</Text>

      <View style={styles.chartContainer}>
        {data.map((week, index) => {
          const plannedHeight = (week.planned / max) * 100;
          const completedHeight = (week.completed / max) * 100;

          return (
            <View key={index} style={styles.barGroup}>
              <View style={styles.barsContainer}>
                <View
                  style={[
                    styles.bar,
                    styles.plannedBar,
                    { height: `${plannedHeight}%` },
                  ]}
                />
                <View
                  style={[
                    styles.bar,
                    styles.completedBar,
                    { height: `${completedHeight}%` },
                  ]}
                />
              </View>
              <Text style={styles.weekLabel}>{week.week}</Text>
            </View>
          );
        })}
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: Colors.primaryLight }]} />
          <Text style={styles.legendText}>Planned</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: Colors.primary }]} />
          <Text style={styles.legendText}>Completed</Text>
        </View>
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
  title: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  chartContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    height: 150,
    paddingBottom: Spacing.sm,
  },
  barGroup: {
    alignItems: 'center',
    flex: 1,
  },
  barsContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 120,
    gap: 4,
  },
  bar: {
    width: 16,
    borderRadius: BorderRadius.sm,
    minHeight: 4,
  },
  plannedBar: {
    backgroundColor: Colors.primaryLight,
    opacity: 0.5,
  },
  completedBar: {
    backgroundColor: Colors.primary,
  },
  weekLabel: {
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    marginTop: Spacing.xs,
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.lg,
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
});
