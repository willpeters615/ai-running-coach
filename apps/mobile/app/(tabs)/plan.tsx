import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format, isSameDay, parseISO, isValid } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight, WorkoutTypeConfig } from '../../src/constants';
import { WeekCalendar, MonthCalendar, WorkoutLegend, WorkoutCard } from '../../src/components';
import { usePlanStore } from '../../src/stores/planStore';
import { useUnits } from '../../src/hooks/useUnits';
import type { PlanDay } from '@ai-running-coach/shared-types';

// Safe haptics helper
const triggerHaptics = (style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) => {
  if (Platform.OS !== 'web') {
    Haptics.impactAsync(style);
  }
};

// Safe date formatting helper
const safeFormatDate = (dateValue: string | Date | undefined | null, formatStr: string, fallback = 'N/A'): string => {
  if (!dateValue) return fallback;
  try {
    const date = typeof dateValue === 'string' ? parseISO(dateValue) : dateValue;
    if (!isValid(date)) return fallback;
    return format(date, formatStr);
  } catch {
    return fallback;
  }
};

const safeParseDateValue = (dateValue: string | Date | undefined | null): Date => {
  if (!dateValue) return new Date();
  try {
    const date = typeof dateValue === 'string' ? parseISO(dateValue) : dateValue;
    return isValid(date) ? date : new Date();
  } catch {
    return new Date();
  }
};

type ViewMode = 'week' | 'month';

export default function PlanScreen() {
  const [refreshing, setRefreshing] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [showPlanMenu, setShowPlanMenu] = useState(false);
  const [workoutToMove, setWorkoutToMove] = useState<{ day: PlanDay; fromDate: Date } | null>(null);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);

  const {
    activePlan,
    planDays,
    selectedDate,
    isLoading,
    fetchPlans,
    fetchWeekDays,
    setSelectedDate,
    archivePlan,
    moveDay,
  } = usePlanStore();

  const { formatDistance, units } = useUnits();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    await fetchPlans();
    await fetchWeekDays();
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, []);

  const handleDateSelect = (date: Date, day?: PlanDay) => {
    setSelectedDate(date);
  };

  const handleWeekChange = (date: Date) => {
    setSelectedDate(date);
    fetchWeekDays(date);
  };

  const handleDayPress = (day: PlanDay) => {
    router.push(`/workout/${day.id}`);
  };

  const handleDayLongPress = (date: Date, day?: PlanDay) => {
    if (!day || day.status === 'completed') return; // Can't reschedule completed workouts

    triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);
    setWorkoutToMove({ day, fromDate: date });
    setShowRescheduleModal(true);
  };

  const handleReschedule = async (toDay: PlanDay) => {
    if (!workoutToMove || !activePlan) return;

    try {
      triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);
      await moveDay(workoutToMove.day.id, toDay.date);
      setShowRescheduleModal(false);
      setWorkoutToMove(null);

      Alert.alert('Success', 'Workout rescheduled successfully');
      await fetchWeekDays();
    } catch (error) {
      Alert.alert('Error', 'Failed to reschedule workout');
    }
  };

  const cancelReschedule = () => {
    setShowRescheduleModal(false);
    setWorkoutToMove(null);
  };

  const handleResetPlan = () => {
    setShowPlanMenu(false);
    triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);

    Alert.alert(
      'Start Fresh?',
      'This will archive your current plan so you can create a new one. Your workout history will be saved.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset & Create New',
          style: 'destructive',
          onPress: async () => {
            try {
              await archivePlan();
              router.push('/onboarding');
            } catch (error) {
              Alert.alert('Error', 'Failed to reset plan. Please try again.');
            }
          },
        },
      ]
    );
  };

  const renderPlanMenuModal = () => (
    <Modal
      visible={showPlanMenu}
      transparent
      animationType="slide"
      onRequestClose={() => setShowPlanMenu(false)}
    >
      <View style={styles.menuOverlay}>
        <TouchableOpacity
          style={styles.menuBackdrop}
          activeOpacity={1}
          onPress={() => setShowPlanMenu(false)}
        />
        <View style={styles.menuContainer}>
          <View style={styles.menuHandle} />
          <View style={styles.menuHeader}>
            <Text style={styles.menuTitle}>Plan Options</Text>
          </View>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={handleResetPlan}
            activeOpacity={0.7}
          >
            <View style={[styles.menuIconContainer, { backgroundColor: Colors.warning + '20' }]}>
              <Ionicons name="refresh" size={22} color={Colors.warning} />
            </View>
            <View style={styles.menuItemContent}>
              <Text style={styles.menuItemTitle}>Reset Plan</Text>
              <Text style={styles.menuItemDescription}>Archive current plan and create a new one</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.textTertiary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.menuItem, styles.menuItemLast]}
            onPress={() => setShowPlanMenu(false)}
            activeOpacity={0.7}
          >
            <View style={[styles.menuIconContainer, { backgroundColor: Colors.surfaceSecondary }]}>
              <Ionicons name="close" size={22} color={Colors.textSecondary} />
            </View>
            <View style={styles.menuItemContent}>
              <Text style={[styles.menuItemTitle, { color: Colors.textSecondary }]}>Cancel</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );

  const selectedDay = planDays.find(
    day => day.date === format(selectedDate, 'yyyy-MM-dd')
  );

  // Calculate weekly stats
  const weeklyStats = React.useMemo(() => {
    const plannedKm = planDays.reduce((sum, day) => sum + (day.targetDistanceKm || 0), 0);
    const completedKm = planDays
      .filter(day => day.status === 'completed')
      .reduce((sum, day) => sum + (day.targetDistanceKm || 0), 0);
    const workouts = planDays.filter(day => day.workoutType !== 'rest').length;
    const completedWorkouts = planDays.filter(
      day => day.workoutType !== 'rest' && day.status === 'completed'
    ).length;

    return { plannedKm, completedKm, workouts, completedWorkouts };
  }, [planDays]);

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <View style={styles.emptyIconContainer}>
        <Ionicons name="calendar-outline" size={64} color={Colors.textTertiary} />
      </View>
      <Text style={styles.emptyTitle}>No Plan Yet</Text>
      <Text style={styles.emptyDescription}>
        Create a personalized training plan to see your schedule here.
      </Text>
      <TouchableOpacity
        style={styles.createPlanButton}
        onPress={() => router.push('/onboarding')}
      >
        <Ionicons name="add" size={20} color={Colors.textInverse} />
        <Text style={styles.createPlanButtonText}>Create Plan</Text>
      </TouchableOpacity>
    </View>
  );

  if (isLoading && !activePlan) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.title}>Training Plan</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading your plan...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!activePlan) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.title}>Training Plan</Text>
        </View>
        {renderEmptyState()}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.title}>Training Plan</Text>
            {activePlan && (
              <Text style={styles.subtitle}>
                {activePlan.goalDistance?.toUpperCase()} - {safeFormatDate(activePlan.goalDate, 'MMM d, yyyy')}
              </Text>
            )}
          </View>
          <View style={styles.headerRight}>
            {/* View Mode Toggle */}
            <View style={styles.viewToggle}>
              <TouchableOpacity
                style={[
                  styles.toggleButton,
                  viewMode === 'week' && styles.toggleButtonActive,
                ]}
                onPress={() => {
                  triggerHaptics();
                  setViewMode('week');
                }}
              >
                <Text
                  style={[
                    styles.toggleText,
                    viewMode === 'week' && styles.toggleTextActive,
                  ]}
                >
                  Week
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.toggleButton,
                  viewMode === 'month' && styles.toggleButtonActive,
                ]}
                onPress={() => {
                  triggerHaptics();
                  setViewMode('month');
                }}
              >
                <Text
                  style={[
                    styles.toggleText,
                    viewMode === 'month' && styles.toggleTextActive,
                  ]}
                >
                  Month
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.planMenuButton}
              onPress={() => {
                triggerHaptics();
                setShowPlanMenu(true);
              }}
            >
              <Ionicons name="ellipsis-horizontal" size={22} color={Colors.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Calendar */}
        {viewMode === 'week' ? (
          <WeekCalendar
            selectedDate={selectedDate}
            planDays={planDays}
            onDateSelect={handleDateSelect}
            onWeekChange={handleWeekChange}
            onDayLongPress={handleDayLongPress}
          />
        ) : (
          <MonthCalendar
            selectedDate={selectedDate}
            planDays={planDays}
            onDateSelect={handleDateSelect}
            onMonthChange={(date) => {
              setSelectedDate(date);
              fetchWeekDays(date);
            }}
          />
        )}

        {/* Legend */}
        <WorkoutLegend />

        {/* Weekly Summary */}
        <View style={styles.weeklySummary}>
          <Text style={styles.sectionTitle}>Week Summary</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{formatDistance(weeklyStats.plannedKm, { includeUnit: false })}</Text>
              <Text style={styles.statLabel}>{units} planned</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={[styles.statValue, { color: Colors.success }]}>
                {formatDistance(weeklyStats.completedKm, { includeUnit: false })}
              </Text>
              <Text style={styles.statLabel}>{units} completed</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>
                {weeklyStats.completedWorkouts}/{weeklyStats.workouts}
              </Text>
              <Text style={styles.statLabel}>workouts</Text>
            </View>
          </View>
        </View>

        {/* Selected Day Details */}
        <View style={styles.selectedDaySection}>
          <Text style={styles.sectionTitle}>
            {format(selectedDate, 'EEEE, MMMM d')}
          </Text>

          {selectedDay ? (
            <WorkoutCard
              day={selectedDay}
              onPress={() => handleDayPress(selectedDay)}
              showStartButton={isSameDay(selectedDate, new Date())}
              onStartWorkout={() => router.push(`/workout/${selectedDay.id}`)}
            />
          ) : (
            <View style={styles.noWorkoutCard}>
              <Ionicons name="calendar-outline" size={32} color={Colors.textTertiary} />
              <Text style={styles.noWorkoutText}>No workout scheduled</Text>
            </View>
          )}
        </View>

        {/* Week Overview */}
        <View style={styles.weekOverview}>
          <Text style={styles.sectionTitle}>This Week</Text>
          {planDays.map((day) => {
            // Normalize workout type (handle variations like 'long-run' vs 'long_run')
            const normalizedType = day.workoutType?.replace(/-/g, '_') || 'easy';
            const config = WorkoutTypeConfig[normalizedType as keyof typeof WorkoutTypeConfig] || WorkoutTypeConfig.easy;
            const isSelected = day.date === format(selectedDate, 'yyyy-MM-dd');

            return (
              <TouchableOpacity
                key={day.id}
                style={[styles.dayRow, isSelected && styles.dayRowSelected]}
                onPress={() => {
                  setSelectedDate(safeParseDateValue(day.date));
                }}
              >
                <View style={styles.dayRowLeft}>
                  <Text style={styles.dayRowDate}>
                    {safeFormatDate(day.date, 'EEE')}
                  </Text>
                  <View style={[styles.dayRowDot, { backgroundColor: config.color }]} />
                  <Text style={styles.dayRowTitle} numberOfLines={1}>
                    {day.title}
                  </Text>
                </View>
                <View style={styles.dayRowRight}>
                  {day.targetDistanceKm && (
                    <Text style={styles.dayRowDistance}>
                      {formatDistance(day.targetDistanceKm)}
                    </Text>
                  )}
                  {day.status === 'completed' && (
                    <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {/* Plan Menu Modal */}
      {renderPlanMenuModal()}

      {/* Reschedule Modal */}
      <Modal
        visible={showRescheduleModal}
        transparent
        animationType="slide"
        onRequestClose={cancelReschedule}
      >
        <View style={styles.menuOverlay}>
          <TouchableOpacity
            style={styles.menuBackdrop}
            activeOpacity={1}
            onPress={cancelReschedule}
          />
          <View style={styles.menuContainer}>
            <View style={styles.menuHeader}>
              <Text style={styles.menuTitle}>Reschedule Workout</Text>
              <TouchableOpacity onPress={cancelReschedule}>
                <Ionicons name="close" size={24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {workoutToMove && (
              <>
                <View style={styles.rescheduleInfo}>
                  <Text style={styles.rescheduleLabel}>Moving:</Text>
                  <Text style={styles.rescheduleWorkout}>{workoutToMove.day.title}</Text>
                  <Text style={styles.rescheduleFrom}>
                    From: {safeFormatDate(workoutToMove.fromDate, 'EEEE, MMM d')}
                  </Text>
                </View>

                <Text style={styles.rescheduleInstruction}>Select a new date:</Text>
                <ScrollView style={styles.daysList}>
                  {planDays.map((day) => {
                    const dayDate = safeParseDateValue(day.date);
                    const isSameAsFrom = isSameDay(dayDate, workoutToMove.fromDate);

                    return (
                      <TouchableOpacity
                        key={day.id}
                        style={[
                          styles.dayItem,
                          isSameAsFrom && styles.dayItemDisabled,
                        ]}
                        onPress={() => handleReschedule(day)}
                        disabled={isSameAsFrom}
                      >
                        <Text style={styles.dayItemDate}>
                          {safeFormatDate(day.date, 'EEE, MMM d')}
                        </Text>
                        {day.workoutType !== 'rest' && (
                          <Text style={styles.dayItemWorkout}>{day.title}</Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </>
            )}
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.lg,
  },
  headerLeft: {
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  planMenuButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surfaceSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  subtitle: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    padding: 2,
  },
  toggleButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  toggleButtonActive: {
    backgroundColor: Colors.surface,
  },
  toggleText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  toggleTextActive: {
    color: Colors.textPrimary,
    fontWeight: FontWeight.medium,
  },
  // Plan Menu Modal Styles
  menuOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  menuBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  menuContainer: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    paddingBottom: Spacing.xl,
  },
  menuHandle: {
    width: 36,
    height: 4,
    backgroundColor: Colors.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  menuHeader: {
    padding: Spacing.md,
    paddingTop: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    alignItems: 'center',
  },
  menuTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  menuItemLast: {
    borderBottomWidth: 0,
  },
  menuIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  menuItemContent: {
    flex: 1,
  },
  menuItemTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  menuItemDescription: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
  },
  loadingText: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    marginTop: Spacing.md,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: Colors.surfaceSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  emptyTitle: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  emptyDescription: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: Spacing.lg,
    paddingHorizontal: Spacing.lg,
  },
  createPlanButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.md,
    gap: Spacing.sm,
  },
  createPlanButtonText: {
    color: Colors.textInverse,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
  },
  weeklySummary: {
    marginTop: Spacing.lg,
  },
  sectionTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statValue: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  statLabel: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  selectedDaySection: {
    marginTop: Spacing.lg,
  },
  noWorkoutCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  noWorkoutText: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
  },
  weekOverview: {
    marginTop: Spacing.lg,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  dayRowSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '10',
  },
  dayRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  dayRowDate: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    width: 40,
  },
  dayRowDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: Spacing.sm,
  },
  dayRowTitle: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    flex: 1,
  },
  dayRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  dayRowDistance: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  // Reschedule Modal Styles
  rescheduleInfo: {
    padding: Spacing.lg,
    backgroundColor: Colors.primary + '10',
    borderRadius: BorderRadius.md,
    margin: Spacing.md,
  },
  rescheduleLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  rescheduleWorkout: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginTop: Spacing.xs,
  },
  rescheduleFrom: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  rescheduleInstruction: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },
  daysList: {
    maxHeight: 300,
    paddingHorizontal: Spacing.md,
  },
  dayItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
  },
  dayItemDisabled: {
    opacity: 0.4,
  },
  dayItemDate: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  dayItemWorkout: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
});
