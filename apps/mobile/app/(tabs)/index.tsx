import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { router } from 'expo-router';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight, WorkoutTypeConfig } from '../../src/constants';
import { WorkoutCard, StructuredWorkoutSteps, CheckInModal, CheckInData } from '../../src/components';
import { usePlanStore } from '../../src/stores/planStore';
import { useUnits } from '../../src/hooks/useUnits';
import { api } from '../../src/lib/api';
import type { PlanDay, CheckIn } from '@ai-running-coach/shared-types';

interface SafetyAlert {
  id: string;
  type: 'warning' | 'caution' | 'info';
  icon: string;
  title: string;
  message: string;
}

export default function TodayScreen() {
  const [refreshing, setRefreshing] = useState(false);
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [todayCheckIn, setTodayCheckIn] = useState<CheckIn | null>(null);
  const [checkInStreak, setCheckInStreak] = useState({ currentStreak: 0, longestStreak: 0 });
  const [weekSummary, setWeekSummary] = useState<{ plannedKm: number; actualKm: number; compliance: number } | null>(null);
  const [lastWeekSummary, setLastWeekSummary] = useState<{ plannedKm: number; actualKm: number } | null>(null);
  const [trainingLoad, setTrainingLoad] = useState<{ ratio: number; status: string } | null>(null);
  const [safetyAlerts, setSafetyAlerts] = useState<SafetyAlert[]>([]);
  const [showAdaptPrompt, setShowAdaptPrompt] = useState(false);
  const { activePlan, todayWorkout, fetchTodayWorkout, isLoading } = usePlanStore();
  const { formatDistance, units } = useUnits();

  const fetchWeekSummary = useCallback(async () => {
    if (!activePlan) {
      setWeekSummary(null);
      setLastWeekSummary(null);
      return;
    }
    try {
      const [currentWeekRes, lastWeekRes, loadRes] = await Promise.all([
        api.getVolumeAnalytics('week'),
        api.getVolumeAnalytics('week'), // Will get last week's data from backend
        api.getTrainingLoad(),
      ]);

      const currentTotals = currentWeekRes.data?.totals;
      setWeekSummary({
        plannedKm: currentTotals?.plannedKm || 0,
        actualKm: currentTotals?.actualKm || 0,
        compliance: currentTotals?.overallCompliance || 0,
      });

      // Get last week's data (this is simplified - in production you'd calculate properly)
      const lastWeekData = currentWeekRes.data?.data;
      if (lastWeekData && lastWeekData.length > 1) {
        setLastWeekSummary({
          plannedKm: lastWeekData[0]?.plannedKm || 0,
          actualKm: lastWeekData[0]?.actualKm || 0,
        });
      }

      setTrainingLoad({
        ratio: loadRes.data?.ratio || 0,
        status: loadRes.data?.status || 'optimal',
      });
    } catch {
      // Ignore; keep previous summary
    }
  }, [activePlan]);

  const fetchCheckInStatus = useCallback(async () => {
    try {
      const [checkInRes, streakRes] = await Promise.all([
        api.getTodayCheckIn(),
        api.getCheckInStreak(),
      ]);
      setTodayCheckIn(checkInRes.data);
      setCheckInStreak(streakRes.data);
    } catch (error) {
      console.log('Error fetching check-in status:', error);
    }
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([fetchTodayWorkout(), fetchCheckInStatus(), fetchWeekSummary()]);
    setRefreshing(false);
  }, [fetchTodayWorkout, fetchCheckInStatus, fetchWeekSummary]);

  useEffect(() => {
    fetchTodayWorkout();
    fetchCheckInStatus();
    fetchWeekSummary();
  }, []);

  // Generate safety alerts based on current data
  useEffect(() => {
    const alerts: SafetyAlert[] = [];

    // High training load warning
    if (trainingLoad && trainingLoad.ratio > 1.5) {
      alerts.push({
        id: 'high-load',
        type: 'warning',
        icon: 'warning',
        title: 'High Training Load',
        message: `Your training load ratio is ${trainingLoad.ratio.toFixed(2)}. Consider reducing volume or taking an extra rest day to prevent injury.`,
      });
    } else if (trainingLoad && trainingLoad.ratio > 1.3) {
      alerts.push({
        id: 'moderate-load',
        type: 'caution',
        icon: 'alert-circle',
        title: 'Elevated Training Load',
        message: 'Your training load is slightly elevated. Monitor fatigue levels closely this week.',
      });
    }

    // Rapid mileage increase warning (>10% rule)
    if (weekSummary && lastWeekSummary && lastWeekSummary.actualKm > 0) {
      const increase = ((weekSummary.plannedKm - lastWeekSummary.actualKm) / lastWeekSummary.actualKm) * 100;
      if (increase > 10) {
        alerts.push({
          id: 'mileage-spike',
          type: 'caution',
          icon: 'trending-up',
          title: 'Rapid Volume Increase',
          message: `Weekly mileage is increasing by ${increase.toFixed(0)}%. The 10% rule recommends slower progression to avoid injury.`,
        });
      }
    }

    // Fatigue + hard workout warning
    if (todayCheckIn && todayCheckIn.fatigue && todayCheckIn.fatigue >= 4 && todayWorkout) {
      const hardWorkouts = ['interval', 'tempo', 'long_run'];
      if (hardWorkouts.includes(todayWorkout.workoutType)) {
        alerts.push({
          id: 'fatigue-warning',
          type: 'caution',
          icon: 'body',
          title: 'High Fatigue Detected',
          message: 'You reported high fatigue but have a hard workout today. Consider making it easier or swapping for an easy run.',
        });
      }
    }

    // Check-in streak reminder (encouraging, not warning)
    if (checkInStreak.currentStreak === 0 && activePlan) {
      alerts.push({
        id: 'checkin-reminder',
        type: 'info',
        icon: 'clipboard',
        title: 'Daily Check-ins Help',
        message: 'Regular check-ins help your coach adapt your plan to how you feel.',
      });
    }

    setSafetyAlerts(alerts);

    // Show adapt prompt if there are warnings or high fatigue
    const shouldShowAdapt =
      alerts.some(a => a.type === 'warning' || a.type === 'caution') ||
      (todayCheckIn && todayCheckIn.fatigue && todayCheckIn.fatigue >= 4) ||
      (trainingLoad && trainingLoad.ratio > 1.4) ||
      (weekSummary && weekSummary.compliance < 50);

    setShowAdaptPrompt(shouldShowAdapt);
  }, [trainingLoad, weekSummary, lastWeekSummary, todayCheckIn, todayWorkout, checkInStreak, activePlan]);

  const handleSubmitCheckIn = async (data: CheckInData) => {
    const today = new Date().toISOString().split('T')[0];
    await api.createCheckIn({
      date: today,
      userId: '', // Will be set by server
      ...data,
    });
    await fetchCheckInStatus();
    Alert.alert('Check-in Complete', 'Thanks for logging how you feel today!');
  };

  const handleStartWorkout = () => {
    if (todayWorkout) {
      router.push(`/workout/${todayWorkout.id}`);
    }
  };

  const handleViewDetails = () => {
    if (todayWorkout) {
      router.push(`/workout/${todayWorkout.id}`);
    }
  };

  const renderGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <View style={styles.emptyIconContainer}>
        <Ionicons name="fitness-outline" size={64} color={Colors.textTertiary} />
      </View>
      <Text style={styles.emptyTitle}>No Plan Yet</Text>
      <Text style={styles.emptyDescription}>
        Create your personalized training plan to get started with AI-powered coaching.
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

  const renderSafetyAlerts = () => {
    if (safetyAlerts.length === 0) return null;

    return (
      <View style={styles.safetyAlertsContainer}>
        {safetyAlerts.map((alert) => {
          const alertStyle = alert.type === 'warning'
            ? styles.alertWarning
            : alert.type === 'caution'
            ? styles.alertCaution
            : styles.alertInfo;

          const iconColor = alert.type === 'warning'
            ? Colors.error
            : alert.type === 'caution'
            ? Colors.warning
            : Colors.info;

          return (
            <View key={alert.id} style={[styles.alertCard, alertStyle]}>
              <View style={styles.alertIconContainer}>
                <Ionicons name={alert.icon as any} size={20} color={iconColor} />
              </View>
              <View style={styles.alertContent}>
                <Text style={styles.alertTitle}>{alert.title}</Text>
                <Text style={styles.alertMessage}>{alert.message}</Text>
              </View>
            </View>
          );
        })}
      </View>
    );
  };

  const renderRestDay = () => (
    <View style={styles.restDayContainer}>
      <View style={styles.restDayIconContainer}>
        <Ionicons name="bed-outline" size={48} color={Colors.rest} />
      </View>
      <Text style={styles.restDayTitle}>Rest Day</Text>
      <Text style={styles.restDayDescription}>
        Recovery is essential for progress. Take it easy today and let your body rebuild.
      </Text>
      <View style={styles.restDayTips}>
        <View style={styles.tipItem}>
          <Ionicons name="water-outline" size={20} color={Colors.info} />
          <Text style={styles.tipText}>Stay hydrated</Text>
        </View>
        <View style={styles.tipItem}>
          <Ionicons name="moon-outline" size={20} color={Colors.info} />
          <Text style={styles.tipText}>Get quality sleep</Text>
        </View>
        <View style={styles.tipItem}>
          <Ionicons name="body-outline" size={20} color={Colors.info} />
          <Text style={styles.tipText}>Light stretching</Text>
        </View>
      </View>
    </View>
  );

  const renderTodayWorkout = (workout: PlanDay) => {
    const workoutConfig = WorkoutTypeConfig[workout.workoutType as keyof typeof WorkoutTypeConfig];

    return (
      <View style={styles.workoutContainer}>
        <WorkoutCard
          day={workout}
          onPress={handleViewDetails}
          onStartWorkout={handleStartWorkout}
          showStartButton={true}
        />

        {workout.structuredSteps && workout.structuredSteps.length > 0 && (
          <View style={styles.stepsSection}>
            <StructuredWorkoutSteps steps={workout.structuredSteps} />
          </View>
        )}

        {workout.notes && (
          <View style={styles.notesContainer}>
            <View style={styles.notesHeader}>
              <Ionicons name="document-text-outline" size={18} color={Colors.textSecondary} />
              <Text style={styles.notesTitle}>Coach Notes</Text>
            </View>
            <Text style={styles.notesText}>{workout.notes}</Text>
          </View>
        )}
      </View>
    );
  };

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
          <View>
            <Text style={styles.greeting}>{renderGreeting()}</Text>
            <Text style={styles.date}>{format(new Date(), 'EEEE, MMMM d')}</Text>
          </View>
          <TouchableOpacity style={styles.notificationButton}>
            <Ionicons name="notifications-outline" size={24} color={Colors.textPrimary} />
          </TouchableOpacity>
        </View>

        {/* Safety Alerts */}
        {renderSafetyAlerts()}

        {/* Adapt Plan Prompt */}
        {showAdaptPrompt && activePlan && (
          <TouchableOpacity
            style={styles.adaptPromptCard}
            onPress={() => router.push('/adapt/request')}
          >
            <View style={styles.adaptPromptIcon}>
              <Ionicons name="options" size={24} color={Colors.primary} />
            </View>
            <View style={styles.adaptPromptContent}>
              <Text style={styles.adaptPromptTitle}>Need to Adjust Your Plan?</Text>
              <Text style={styles.adaptPromptDescription}>
                Your AI coach can suggest modifications based on how you're feeling.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.textTertiary} />
          </TouchableOpacity>
        )}

        {/* Main Content */}
        {!activePlan ? (
          renderEmptyState()
        ) : !todayWorkout ? (
          <View style={styles.loadingContainer}>
            <Text style={styles.loadingText}>Loading today's workout...</Text>
          </View>
        ) : todayWorkout.workoutType === 'rest' ? (
          renderRestDay()
        ) : (
          renderTodayWorkout(todayWorkout)
        )}

        {/* Daily Check-in Card */}
        {activePlan && !todayCheckIn && (
          <TouchableOpacity
            style={styles.checkInCard}
            onPress={() => setShowCheckInModal(true)}
          >
            <View style={styles.checkInLeft}>
              <View style={styles.checkInIconContainer}>
                <Ionicons name="clipboard-outline" size={24} color={Colors.primary} />
              </View>
              <View>
                <Text style={styles.checkInTitle}>Daily Check-in</Text>
                <Text style={styles.checkInSubtitle}>
                  {checkInStreak.currentStreak > 0
                    ? `${checkInStreak.currentStreak} day streak!`
                    : 'Log how you feel today'}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.textTertiary} />
          </TouchableOpacity>
        )}

        {/* Check-in Completed Badge */}
        {activePlan && todayCheckIn && (
          <View style={styles.checkInCompletedCard}>
            <View style={styles.checkInLeft}>
              <View style={[styles.checkInIconContainer, styles.checkInIconCompleted]}>
                <Ionicons name="checkmark-circle" size={24} color={Colors.success} />
              </View>
              <View>
                <Text style={styles.checkInTitle}>Checked in today</Text>
                <Text style={styles.checkInSubtitle}>
                  {checkInStreak.currentStreak > 0
                    ? `${checkInStreak.currentStreak} day streak`
                    : 'Great job!'}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={() => setShowCheckInModal(true)}>
              <Text style={styles.editLink}>Edit</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Weekly Summary */}
        {activePlan && (
          <View style={styles.weekSummary}>
            <Text style={styles.weekSummaryTitle}>This Week</Text>
            <View style={styles.weekStats}>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>
                  {formatDistance(weekSummary?.plannedKm || 0, { includeUnit: false })}
                </Text>
                <Text style={styles.statLabel}>{units} planned</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statValue}>
                  {formatDistance(weekSummary?.actualKm || 0, { includeUnit: false })}
                </Text>
                <Text style={styles.statLabel}>{units} completed</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{weekSummary?.compliance ?? 0}%</Text>
                <Text style={styles.statLabel}>compliance</Text>
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Check-in Modal */}
      <CheckInModal
        visible={showCheckInModal}
        onClose={() => setShowCheckInModal(false)}
        onSubmit={handleSubmitCheckIn}
        showRPE={todayWorkout?.status === 'completed'}
      />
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
  greeting: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  date: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  notificationButton: {
    padding: Spacing.sm,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.full,
  },
  emptyState: {
    alignItems: 'center',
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
  loadingContainer: {
    paddingVertical: Spacing.xxl,
    alignItems: 'center',
  },
  loadingText: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
  },
  restDayContainer: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
  },
  restDayIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: Colors.rest + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  restDayTitle: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  restDayDescription: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: Spacing.lg,
    paddingHorizontal: Spacing.md,
  },
  restDayTips: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    width: '100%',
  },
  tipItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  tipText: {
    fontSize: FontSize.md,
    color: Colors.textPrimary,
  },
  workoutContainer: {
    gap: Spacing.md,
  },
  stepsSection: {
    marginTop: Spacing.sm,
  },
  notesContainer: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
  },
  notesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  notesTitle: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
  },
  notesText: {
    fontSize: FontSize.md,
    color: Colors.textPrimary,
    lineHeight: 22,
  },
  weekSummary: {
    marginTop: Spacing.xl,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  weekSummaryTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  weekStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  statLabel: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  statDivider: {
    width: 1,
    backgroundColor: Colors.border,
  },
  checkInCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.primary + '10',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginTop: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.primary + '30',
  },
  checkInCompletedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.success + '10',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginTop: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.success + '30',
  },
  checkInLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  checkInIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary + '20',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkInIconCompleted: {
    backgroundColor: Colors.success + '20',
  },
  checkInTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  checkInSubtitle: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  editLink: {
    fontSize: FontSize.sm,
    color: Colors.primary,
    fontWeight: FontWeight.semibold,
  },
  safetyAlertsContainer: {
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  alertCard: {
    flexDirection: 'row',
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  alertWarning: {
    backgroundColor: Colors.error + '10',
    borderColor: Colors.error + '30',
  },
  alertCaution: {
    backgroundColor: Colors.warning + '10',
    borderColor: Colors.warning + '30',
  },
  alertInfo: {
    backgroundColor: Colors.info + '10',
    borderColor: Colors.info + '30',
  },
  alertIconContainer: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  alertContent: {
    flex: 1,
  },
  alertTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  alertMessage: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  adaptPromptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary + '10',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primary + '30',
    gap: Spacing.md,
  },
  adaptPromptIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primary + '20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  adaptPromptContent: {
    flex: 1,
  },
  adaptPromptTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  adaptPromptDescription: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
});
