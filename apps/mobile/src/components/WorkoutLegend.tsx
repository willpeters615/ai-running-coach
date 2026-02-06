import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Spacing, BorderRadius, FontSize, WorkoutTypeConfig } from '../constants';

export function WorkoutLegend() {
  const legendItems = [
    { key: 'easy', ...WorkoutTypeConfig.easy },
    { key: 'workout', ...WorkoutTypeConfig.workout },
    { key: 'long_run', ...WorkoutTypeConfig.long_run },
    { key: 'rest', ...WorkoutTypeConfig.rest },
    { key: 'cross_train', ...WorkoutTypeConfig.cross_train },
  ];

  return (
    <View style={styles.container}>
      {legendItems.map((item) => (
        <View key={item.key} style={styles.item}>
          <View style={[styles.dot, { backgroundColor: item.color }]} />
          <Text style={styles.label}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  label: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
});
