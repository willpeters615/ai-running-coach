import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight } from '../constants';
import type { WorkoutStep } from '@ai-running-coach/shared-types';

interface StructuredWorkoutStepsProps {
  steps: WorkoutStep[];
}

const stepTypeConfig = {
  warmup: {
    label: 'Warm Up',
    color: Colors.easy,
    icon: 'sunny-outline',
  },
  interval: {
    label: 'Intervals',
    color: Colors.workout,
    icon: 'flash-outline',
  },
  cooldown: {
    label: 'Cool Down',
    color: Colors.info,
    icon: 'snow-outline',
  },
  recovery: {
    label: 'Recovery',
    color: Colors.easy,
    icon: 'pause-outline',
  },
  steady: {
    label: 'Steady',
    color: Colors.longRun,
    icon: 'speedometer-outline',
  },
} as const;

export function StructuredWorkoutSteps({ steps }: StructuredWorkoutStepsProps) {
  const formatDuration = (minutes: number | undefined) => {
    if (!minutes) return '';
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  };

  const renderStep = (step: WorkoutStep, index: number) => {
    const config = stepTypeConfig[step.type as keyof typeof stepTypeConfig] || stepTypeConfig.steady;

    if (step.type === 'interval' && step.reps) {
      return (
        <View key={index} style={styles.stepContainer}>
          <View style={[styles.stepIndicator, { backgroundColor: config.color }]} />
          <View style={styles.stepContent}>
            <View style={styles.stepHeader}>
              <Ionicons name={config.icon as any} size={18} color={config.color} />
              <Text style={styles.stepLabel}>{config.label}</Text>
            </View>
            <Text style={styles.stepDetail}>
              {step.reps}x {formatDuration(step.workMin)} @ {step.workIntensity}
            </Text>
            {step.recoverMin && (
              <Text style={styles.stepSubDetail}>
                {formatDuration(step.recoverMin)} recovery @ {step.recoverIntensity}
              </Text>
            )}
          </View>
        </View>
      );
    }

    return (
      <View key={index} style={styles.stepContainer}>
        <View style={[styles.stepIndicator, { backgroundColor: config.color }]} />
        <View style={styles.stepContent}>
          <View style={styles.stepHeader}>
            <Ionicons name={config.icon as any} size={18} color={config.color} />
            <Text style={styles.stepLabel}>{config.label}</Text>
          </View>
          <Text style={styles.stepDetail}>
            {formatDuration(step.durationMin)} @ {step.intensity}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Workout Structure</Text>
      <View style={styles.stepsContainer}>
        {steps.map((step, index) => renderStep(step, index))}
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
  stepsContainer: {
    gap: Spacing.sm,
  },
  stepContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  stepIndicator: {
    width: 4,
    borderRadius: 2,
    marginRight: Spacing.md,
    alignSelf: 'stretch',
    minHeight: 48,
  },
  stepContent: {
    flex: 1,
    paddingVertical: Spacing.xs,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  stepLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  stepDetail: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  stepSubDetail: {
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    marginTop: Spacing.xs,
  },
});
