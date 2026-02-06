import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight } from '../../../src/constants';
import { usePlanStore } from '../../../src/stores/planStore';
import { useUnits } from '../../../src/hooks/useUnits';
import { api } from '../../../src/lib/api';
import type { PlanDay } from '@ai-running-coach/shared-types';

// Safe haptics helper
const triggerHaptics = (style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) => {
  if (Platform.OS !== 'web') {
    Haptics.impactAsync(style);
  }
};

type WorkoutStatus = 'ready' | 'running' | 'paused' | 'completed';

export default function WorkoutTrackingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [workout, setWorkout] = useState<PlanDay | null>(null);
  const [status, setStatus] = useState<WorkoutStatus>('ready');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [distance, setDistance] = useState('');
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const [rpe, setRpe] = useState(3);
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(0);
  const pausedTimeRef = useRef<number>(0);

  const { planDays, updateDay } = usePlanStore();
  const { formatDistance, formatPace, convertDistance, units } = useUnits();

  useEffect(() => {
    // Load workout
    const localWorkout = planDays.find(day => day.id === id);
    if (localWorkout) {
      setWorkout(localWorkout);
      // Pre-fill distance if target is set
      if (localWorkout.targetDistanceKm) {
        setDistance(convertDistance(localWorkout.targetDistanceKm)?.toFixed(2) || '');
      }
    }
  }, [id, planDays]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  const startTimer = () => {
    triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);
    setStatus('running');
    startTimeRef.current = Date.now() - (pausedTimeRef.current || 0);

    timerRef.current = setInterval(() => {
      const now = Date.now();
      const elapsed = Math.floor((now - startTimeRef.current) / 1000);
      setElapsedSeconds(elapsed);
    }, 1000);
  };

  const pauseTimer = () => {
    triggerHaptics();
    setStatus('paused');
    pausedTimeRef.current = Date.now() - startTimeRef.current;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const resumeTimer = () => {
    startTimer();
  };

  const finishWorkout = () => {
    triggerHaptics(Haptics.ImpactFeedbackStyle.Heavy);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setStatus('completed');
    setShowCompletionModal(true);
  };

  const saveWorkout = async () => {
    if (!workout || isSaving) return;

    setIsSaving(true);
    try {
      const distanceKm = distance ? parseFloat(distance) * (units === 'mi' ? 1.60934 : 1) : 0;
      const durationMin = Math.floor(elapsedSeconds / 60);

      // Create activity (if API endpoint exists)
      // For now, just mark the day as completed
      await updateDay(workout.id, {
        status: 'completed',
        completedAt: new Date().toISOString(),
        actualDistanceKm: distanceKm,
        actualDurationMin: durationMin,
        rpe,
        notes: notes.trim() || undefined,
      });

      triggerHaptics(Haptics.ImpactFeedbackStyle.Heavy);
      Alert.alert(
        'Workout Complete! 🎉',
        'Great job! Your workout has been saved.',
        [
          {
            text: 'Done',
            onPress: () => router.back(),
          },
        ]
      );
    } catch (error) {
      Alert.alert('Error', 'Failed to save workout. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const cancelWorkout = () => {
    Alert.alert(
      'Cancel Workout?',
      'Are you sure you want to cancel? Your progress will not be saved.',
      [
        { text: 'Keep Going', style: 'cancel' },
        {
          text: 'Cancel Workout',
          style: 'destructive',
          onPress: () => router.back(),
        },
      ]
    );
  };

  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const calculatePace = () => {
    const distanceValue = parseFloat(distance);
    if (!distanceValue || elapsedSeconds === 0) return null;

    const distanceKm = units === 'mi' ? distanceValue * 1.60934 : distanceValue;
    const paceMinPerKm = (elapsedSeconds / 60) / distanceKm;

    return formatPace(paceMinPerKm);
  };

  if (!workout) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Loading workout...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const pace = calculatePace();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={cancelWorkout} style={styles.backButton}>
          <Ionicons name="close" size={28} color={Colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>{workout.title}</Text>
          <Text style={styles.headerSubtitle}>
            {workout.targetDistanceKm ? formatDistance(workout.targetDistanceKm) : 'No target'}
          </Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        {/* Timer Display */}
        <View style={styles.timerSection}>
          <Text style={styles.timerLabel}>Time</Text>
          <Text style={styles.timerDisplay}>{formatTime(elapsedSeconds)}</Text>

          {status === 'ready' && (
            <TouchableOpacity style={styles.startButton} onPress={startTimer}>
              <Ionicons name="play" size={32} color={Colors.textInverse} />
              <Text style={styles.startButtonText}>Start Workout</Text>
            </TouchableOpacity>
          )}

          {status === 'running' && (
            <View style={styles.controlButtons}>
              <TouchableOpacity style={styles.pauseButton} onPress={pauseTimer}>
                <Ionicons name="pause" size={28} color={Colors.textInverse} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.finishButton} onPress={finishWorkout}>
                <Ionicons name="checkmark" size={28} color={Colors.textInverse} />
                <Text style={styles.finishButtonText}>Finish</Text>
              </TouchableOpacity>
            </View>
          )}

          {status === 'paused' && (
            <View style={styles.controlButtons}>
              <TouchableOpacity style={styles.resumeButton} onPress={resumeTimer}>
                <Ionicons name="play" size={28} color={Colors.textInverse} />
                <Text style={styles.resumeButtonText}>Resume</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.finishButton} onPress={finishWorkout}>
                <Ionicons name="checkmark" size={28} color={Colors.textInverse} />
                <Text style={styles.finishButtonText}>Finish</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Stats */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Distance ({units})</Text>
            <TextInput
              style={styles.distanceInput}
              value={distance}
              onChangeText={setDistance}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={Colors.textTertiary}
            />
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Pace (min/{units})</Text>
            <Text style={styles.statValue}>{pace || '—'}</Text>
          </View>
        </View>

        {/* Workout Details */}
        {workout.description && (
          <View style={styles.detailsCard}>
            <Text style={styles.detailsTitle}>Workout Details</Text>
            <Text style={styles.detailsText}>{workout.description}</Text>
          </View>
        )}

        {workout.targetZones && workout.targetZones.length > 0 && (
          <View style={styles.zonesCard}>
            <Text style={styles.zonesTitle}>Target Zones</Text>
            {workout.targetZones.map((zone: any, index: number) => (
              <View key={index} style={styles.zoneItem}>
                <Text style={styles.zoneName}>{zone.name}</Text>
                <Text style={styles.zoneRange}>
                  {zone.from} - {zone.to} {zone.unit}
                </Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Completion Modal */}
      <Modal
        visible={showCompletionModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCompletionModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <Text style={styles.modalTitle}>How was your workout?</Text>

            {/* RPE Scale */}
            <View style={styles.rpeSection}>
              <Text style={styles.rpeLabel}>Rate of Perceived Exertion (1-10)</Text>
              <View style={styles.rpeScale}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((value) => (
                  <TouchableOpacity
                    key={value}
                    style={[
                      styles.rpeButton,
                      rpe === value && styles.rpeButtonSelected,
                    ]}
                    onPress={() => {
                      triggerHaptics();
                      setRpe(value);
                    }}
                  >
                    <Text
                      style={[
                        styles.rpeButtonText,
                        rpe === value && styles.rpeButtonTextSelected,
                      ]}
                    >
                      {value}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.rpeLabels}>
                <Text style={styles.rpeHint}>Very Easy</Text>
                <Text style={styles.rpeHint}>Max Effort</Text>
              </View>
            </View>

            {/* Notes */}
            <View style={styles.notesSection}>
              <Text style={styles.notesLabel}>Notes (Optional)</Text>
              <TextInput
                style={styles.notesInput}
                value={notes}
                onChangeText={setNotes}
                placeholder="How did the workout feel? Any issues?"
                placeholderTextColor={Colors.textTertiary}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />
            </View>

            {/* Actions */}
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.skipButton}
                onPress={() => {
                  setShowCompletionModal(false);
                  router.back();
                }}
              >
                <Text style={styles.skipButtonText}>Skip</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
                onPress={saveWorkout}
                disabled={isSaving}
              >
                <Text style={styles.saveButtonText}>
                  {isSaving ? 'Saving...' : 'Save Workout'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  loadingText: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backButton: {
    padding: Spacing.xs,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  placeholder: {
    width: 44,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: Spacing.md,
  },
  timerSection: {
    alignItems: 'center',
    paddingVertical: Spacing.xxl,
  },
  timerLabel: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: Spacing.sm,
  },
  timerDisplay: {
    fontSize: 72,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
    fontVariant: ['tabular-nums'],
  },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xxl,
    paddingVertical: Spacing.lg,
    borderRadius: BorderRadius.full,
    marginTop: Spacing.xxl,
  },
  startButtonText: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textInverse,
  },
  controlButtons: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.xxl,
  },
  pauseButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.warning,
    justifyContent: 'center',
    alignItems: 'center',
  },
  resumeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    borderRadius: BorderRadius.full,
  },
  resumeButtonText: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textInverse,
  },
  finishButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.success,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    borderRadius: BorderRadius.full,
  },
  finishButtonText: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textInverse,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statLabel: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  distanceInput: {
    fontSize: 32,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    padding: 0,
  },
  statValue: {
    fontSize: 32,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  detailsCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  detailsTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  detailsText: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    lineHeight: 22,
  },
  zonesCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  zonesTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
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
    color: Colors.textPrimary,
  },
  zoneRange: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  modalTitle: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    textAlign: 'center',
    marginBottom: Spacing.xl,
  },
  rpeSection: {
    marginBottom: Spacing.xl,
  },
  rpeLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  rpeScale: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'space-between',
  },
  rpeButton: {
    width: '18%',
    aspectRatio: 1,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.border,
  },
  rpeButtonSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  rpeButtonText: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
  },
  rpeButtonTextSelected: {
    color: Colors.textInverse,
  },
  rpeLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
  },
  rpeHint: {
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
  },
  notesSection: {
    marginBottom: Spacing.xl,
  },
  notesLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  notesInput: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
    minHeight: 100,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  skipButton: {
    flex: 1,
    paddingVertical: Spacing.lg,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
  },
  skipButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
  },
  saveButton: {
    flex: 2,
    paddingVertical: Spacing.lg,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textInverse,
  },
});
