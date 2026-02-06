import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  Share,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, router } from 'expo-router';
import { format, parseISO, isValid } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight, WorkoutTypeConfig } from '../../src/constants';
import { StructuredWorkoutSteps } from '../../src/components';
import { usePlanStore } from '../../src/stores/planStore';
import { useUnits } from '../../src/hooks/useUnits';
import { api } from '../../src/lib/api';
import type { PlanDay } from '@ai-running-coach/shared-types';

// Safe haptics helper
const triggerHaptics = (style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) => {
  if (Platform.OS !== 'web') {
    Haptics.impactAsync(style);
  }
};

const triggerNotification = (type: Haptics.NotificationFeedbackType) => {
  if (Platform.OS !== 'web') {
    Haptics.notificationAsync(type);
  }
};

// Safe date formatting helper
const safeFormatDate = (dateValue: string | Date | undefined | null, formatStr: string, fallback = ''): string => {
  if (!dateValue) return fallback;
  try {
    const date = typeof dateValue === 'string' ? parseISO(dateValue) : dateValue;
    if (!isValid(date)) return fallback;
    return format(date, formatStr);
  } catch {
    return fallback;
  }
};

export default function WorkoutDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [workout, setWorkout] = useState<PlanDay | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const { planDays, updateDay, activePlan, fetchPlans } = usePlanStore();
  const { formatDistance, formatPaceRange, units } = useUnits();

  // Debug logging for units
  console.log('[WorkoutDetail] units:', units, 'activePlan units:', activePlan?.questionnaireData?.units);

  useEffect(() => {
    // Ensure activePlan is loaded (needed for correct units)
    if (!activePlan) {
      console.log('[WorkoutDetail] Fetching activePlan for units...');
      fetchPlans();
    }
  }, [activePlan, fetchPlans]);

  useEffect(() => {
    // First try to find in local state
    const localWorkout = planDays.find(day => day.id === id);
    if (localWorkout) {
      setWorkout(localWorkout);
      setIsLoading(false);
    } else {
      (async () => {
        try {
          if (typeof id !== 'string') {
            setWorkout(null);
            return;
          }
          const response = await api.getPlanDay(id);
          setWorkout(response.data || null);
        } catch {
          setWorkout(null);
        } finally {
          setIsLoading(false);
        }
      })();
    }
  }, [id, planDays]);

  const handleClose = () => {
    router.back();
  };

  const handleStartWorkout = () => {
    triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);
    if (workout) {
      router.push(`/workout/tracking/${workout.id}`);
    }
  };

  const handleExportToDevice = async (provider: string) => {
    if (!workout) return;

    setIsExporting(true);
    triggerHaptics(Haptics.ImpactFeedbackStyle.Light);

    try {
      await api.exportWorkout(workout.id, provider);
      Alert.alert('Success', `Workout exported to ${provider}.`);
    } catch (error) {
      Alert.alert('Error', 'Failed to export workout. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareWorkout = async () => {
    if (!workout) return;

    triggerHaptics(Haptics.ImpactFeedbackStyle.Light);

    try {
      const response = await api.getWorkoutExportText(workout.id);
      const text = response.data.text;

      if (Platform.OS === 'web') {
        await Clipboard.setStringAsync(text);
        Alert.alert('Copied!', 'Workout details copied to clipboard.');
      } else {
        await Share.share({
          message: text,
          title: workout.title,
        });
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to share workout.');
    }
  };

  const handleCopyToClipboard = async () => {
    if (!workout) return;

    triggerHaptics(Haptics.ImpactFeedbackStyle.Light);

    try {
      const response = await api.getWorkoutExportText(workout.id);
      await Clipboard.setStringAsync(response.data.text);
      Alert.alert('Copied!', 'Workout details copied to clipboard.');
    } catch (error) {
      Alert.alert('Error', 'Failed to copy workout.');
    }
  };

  const handleMarkComplete = async () => {
    if (!workout) return;

    triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert(
      'Mark as Complete',
      'Mark this workout as completed?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Complete',
          onPress: async () => {
            await updateDay(workout.id, { status: 'completed' });
            setWorkout({ ...workout, status: 'completed' });
            triggerNotification(Haptics.NotificationFeedbackType.Success);
          },
        },
      ]
    );
  };

  const handleSkip = async () => {
    if (!workout) return;

    Alert.alert(
      'Skip Workout',
      'Are you sure you want to skip this workout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Skip',
          style: 'destructive',
          onPress: async () => {
            await updateDay(workout.id, { status: 'skipped' });
            setWorkout({ ...workout, status: 'skipped' });
            router.back();
          },
        },
      ]
    );
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!workout) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color={Colors.textPrimary} />
          </TouchableOpacity>
        </View>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle-outline" size={64} color={Colors.textTertiary} />
          <Text style={styles.errorText}>Workout not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Normalize workout type (handle variations like 'long-run' vs 'long_run')
  const normalizedType = workout.workoutType?.replace(/-/g, '_') || 'easy';
  const workoutConfig = WorkoutTypeConfig[normalizedType as keyof typeof WorkoutTypeConfig] || WorkoutTypeConfig.easy;
  const isCompleted = workout.status === 'completed';
  const isSkipped = workout.status === 'skipped';

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
          <Ionicons name="close" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerDate}>{safeFormatDate(workout.date, 'EEEE, MMM d')}</Text>
        <TouchableOpacity onPress={handleSkip} style={styles.moreButton}>
          <Ionicons name="ellipsis-horizontal" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Status Badge */}
        {(isCompleted || isSkipped) && (
          <View style={[styles.statusBadge, isCompleted ? styles.completedBadge : styles.skippedBadge]}>
            <Ionicons
              name={isCompleted ? 'checkmark-circle' : 'close-circle'}
              size={16}
              color={isCompleted ? Colors.success : Colors.textSecondary}
            />
            <Text style={[styles.statusText, isCompleted && styles.completedText]}>
              {isCompleted ? 'Completed' : 'Skipped'}
            </Text>
          </View>
        )}

        {/* Workout Type Badge */}
        <View style={[styles.typeBadge, { backgroundColor: workoutConfig.color + '20' }]}>
          <Ionicons
            name={workoutConfig.icon as any}
            size={20}
            color={workoutConfig.color}
          />
          <Text style={[styles.typeLabel, { color: workoutConfig.color }]}>
            {workoutConfig.label}
          </Text>
        </View>

        {/* Title and Description */}
        <Text style={styles.title}>{workout.title}</Text>
        {workout.description && (
          <Text style={styles.description}>{workout.description}</Text>
        )}

        {/* Metrics */}
        <View style={styles.metricsContainer}>
          {workout.targetDistanceKm && (
            <View style={styles.metricCard}>
              <Ionicons name="navigate-outline" size={24} color={Colors.primary} />
              <Text style={styles.metricValue}>{formatDistance(workout.targetDistanceKm, { includeUnit: false })}</Text>
              <Text style={styles.metricLabel}>{units}</Text>
            </View>
          )}
          {workout.targetDurationMin && (
            <View style={styles.metricCard}>
              <Ionicons name="time-outline" size={24} color={Colors.workout} />
              <Text style={styles.metricValue}>{workout.targetDurationMin}</Text>
              <Text style={styles.metricLabel}>min</Text>
            </View>
          )}
          {workout.warmupMin && (
            <View style={styles.metricCard}>
              <Ionicons name="sunny-outline" size={24} color={Colors.easy} />
              <Text style={styles.metricValue}>{workout.warmupMin}</Text>
              <Text style={styles.metricLabel}>warmup</Text>
            </View>
          )}
        </View>

        {/* Workout Breakdown - Always show if we have structured steps or basic info */}
        <View style={styles.breakdownSection}>
          <Text style={styles.sectionTitle}>Workout Breakdown</Text>
          <View style={styles.breakdownContainer}>
            {/* Show warmup from workout.warmupMin OR from structured steps, not both */}
            {workout.warmupMin && (
              <View style={styles.breakdownItem}>
                <View style={[styles.breakdownDot, { backgroundColor: Colors.easy }]} />
                <View style={styles.breakdownContent}>
                  <Text style={styles.breakdownTitle}>Warm-up</Text>
                  <Text style={styles.breakdownDetail}>{workout.warmupMin} min easy running</Text>
                </View>
              </View>
            )}

            {workout.structuredSteps && workout.structuredSteps.length > 0 ? (
              // Filter out warmup/cooldown from structured steps if we already have them from workout fields
              workout.structuredSteps
                .filter((step: any) => {
                  if (step.type === 'warmup' && workout.warmupMin) return false;
                  if (step.type === 'cooldown' && workout.cooldownMin) return false;
                  return true;
                })
                .map((step: any, index: number) => (
                <View key={index} style={styles.breakdownItem}>
                  <View style={[styles.breakdownDot, {
                    backgroundColor: step.type === 'warmup' ? Colors.easy :
                                    step.type === 'cooldown' ? Colors.easy :
                                    Colors.workout
                  }]} />
                  <View style={styles.breakdownContent}>
                    <Text style={styles.breakdownTitle}>
                      {step.type === 'interval'
                        ? `${step.reps}x ${step.work_min || step.workMin} min intervals`
                        : step.type === 'tempo'
                        ? 'Tempo'
                        : step.type === 'warmup'
                        ? 'Warm-up'
                        : step.type === 'cooldown'
                        ? 'Cool-down'
                        : step.type?.charAt(0).toUpperCase() + step.type?.slice(1)}
                    </Text>
                    <Text style={styles.breakdownDetail}>
                      {step.type === 'interval'
                        ? `${step.work_intensity || step.workIntensity || 'Hard'} with ${step.recover_min || step.recoverMin} min recovery`
                        : step.distance_km || step.distanceKm
                        ? `${formatDistance(step.distance_km || step.distanceKm)} at ${step.intensity || 'target pace'}`
                        : `${step.duration_min || step.durationMin} min at ${step.intensity || 'easy pace'}`}
                    </Text>
                  </View>
                </View>
              ))
            ) : workout.targetDistanceKm && !workout.warmupMin ? (
              <View style={styles.breakdownItem}>
                <View style={[styles.breakdownDot, { backgroundColor: workoutConfig.color }]} />
                <View style={styles.breakdownContent}>
                  <Text style={styles.breakdownTitle}>{workout.title}</Text>
                  <Text style={styles.breakdownDetail}>
                    {formatDistance(workout.targetDistanceKm)} at {workout.targetMetric === 'hr' ? 'target heart rate' : 'easy pace'}
                  </Text>
                </View>
              </View>
            ) : null}

            {/* Show cooldown from workout.cooldownMin OR from structured steps, not both */}
            {workout.cooldownMin && (
              <View style={styles.breakdownItem}>
                <View style={[styles.breakdownDot, { backgroundColor: Colors.easy }]} />
                <View style={styles.breakdownContent}>
                  <Text style={styles.breakdownTitle}>Cool-down</Text>
                  <Text style={styles.breakdownDetail}>{workout.cooldownMin} min easy running</Text>
                </View>
              </View>
            )}
          </View>
        </View>

        {/* Target Zones */}
        {workout.targetZones && workout.targetZones.length > 0 && (
          <View style={styles.zonesSection}>
            <Text style={styles.sectionTitle}>Target Zones</Text>
            <View style={styles.zonesContainer}>
              {workout.targetZones.map((zone: any, index: number) => (
                <View key={index} style={styles.zoneItem}>
                  <Text style={styles.zoneName}>{zone.name}</Text>
                  <Text style={styles.zoneRange}>
                    {zone.unit?.includes('min')
                      ? formatPaceRange(zone.from, zone.to, zone.unit)
                      : `${zone.from} - ${zone.to} ${zone.unit}`}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Notes */}
        {workout.notes && (
          <View style={styles.notesSection}>
            <Text style={styles.sectionTitle}>Coach Notes</Text>
            <View style={styles.notesCard}>
              <Text style={styles.notesText}>{workout.notes}</Text>
            </View>
          </View>
        )}

        {/* Share/Copy Options - Always available */}
        <View style={styles.exportSection}>
          <Text style={styles.sectionTitle}>Share Workout</Text>
          <View style={styles.exportButtons}>
            <TouchableOpacity
              style={styles.exportButton}
              onPress={handleShareWorkout}
            >
              <Ionicons name="share-outline" size={24} color={Colors.primary} />
              <Text style={styles.exportButtonText}>Share</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.exportButton}
              onPress={handleCopyToClipboard}
            >
              <Ionicons name="copy-outline" size={24} color={Colors.textSecondary} />
              <Text style={styles.exportButtonText}>Copy</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Export to Device Options */}
        {!isCompleted && !isSkipped && (
          <View style={styles.exportSection}>
            <Text style={styles.sectionTitle}>Export to Device</Text>
            <View style={styles.exportButtons}>
              <TouchableOpacity
                style={styles.exportButton}
                onPress={() => handleExportToDevice('garmin')}
                disabled={isExporting}
              >
                <Ionicons name="watch-outline" size={24} color={Colors.info} />
                <Text style={styles.exportButtonText}>Garmin</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.exportButton}
                onPress={() => handleExportToDevice('coros')}
                disabled={isExporting}
              >
                <Ionicons name="fitness-outline" size={24} color={Colors.success} />
                <Text style={styles.exportButtonText}>COROS</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Bottom Actions */}
      {!isCompleted && !isSkipped && (
        <View style={styles.bottomActions}>
          <TouchableOpacity
            style={styles.completeButton}
            onPress={handleMarkComplete}
          >
            <Ionicons name="checkmark" size={20} color={Colors.textSecondary} />
            <Text style={styles.completeButtonText}>Mark Complete</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.startButton, { backgroundColor: workoutConfig.color }]}
            onPress={handleStartWorkout}
          >
            <Ionicons name="play" size={24} color={Colors.textInverse} />
            <Text style={styles.startButtonText}>Start Workout</Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: FontSize.lg,
    color: Colors.textSecondary,
    marginTop: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  closeButton: {
    padding: Spacing.xs,
  },
  headerDate: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textPrimary,
  },
  moreButton: {
    padding: Spacing.xs,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: 120,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.full,
    marginBottom: Spacing.md,
  },
  completedBadge: {
    backgroundColor: Colors.success + '20',
  },
  skippedBadge: {
    backgroundColor: Colors.surfaceSecondary,
  },
  statusText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  completedText: {
    color: Colors.success,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    marginBottom: Spacing.md,
  },
  typeLabel: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
  },
  title: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  description: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    lineHeight: 24,
    marginBottom: Spacing.lg,
  },
  metricsContainer: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  metricCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  metricValue: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginTop: Spacing.sm,
  },
  metricLabel: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
  stepsSection: {
    marginBottom: Spacing.lg,
  },
  breakdownSection: {
    marginBottom: Spacing.lg,
  },
  breakdownContainer: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  breakdownItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  breakdownDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 4,
    marginRight: Spacing.md,
  },
  breakdownContent: {
    flex: 1,
  },
  breakdownTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  breakdownDetail: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  sectionTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  zonesSection: {
    marginBottom: Spacing.lg,
  },
  zonesContainer: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  zoneItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  zoneName: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textPrimary,
  },
  zoneRange: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
  },
  notesSection: {
    marginBottom: Spacing.lg,
  },
  notesCard: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
  },
  notesText: {
    fontSize: FontSize.md,
    color: Colors.textPrimary,
    lineHeight: 22,
  },
  exportSection: {
    marginBottom: Spacing.lg,
  },
  exportButtons: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  exportButton: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  exportButtonText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  bottomActions: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    padding: Spacing.md,
    paddingBottom: Spacing.lg,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: Spacing.sm,
  },
  completeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    gap: Spacing.sm,
  },
  completeButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  startButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    gap: Spacing.sm,
  },
  startButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textInverse,
  },
});
