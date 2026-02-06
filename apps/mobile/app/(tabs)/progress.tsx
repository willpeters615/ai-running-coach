import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { router } from 'expo-router';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight } from '../../src/constants';
import { ProgressBar, WeeklyVolumeChart } from '../../src/components';
import { usePlanStore } from '../../src/stores/planStore';
import { useUnits } from '../../src/hooks/useUnits';
import { api } from '../../src/lib/api';

export default function ProgressScreen() {
  const [refreshing, setRefreshing] = useState(false);
  const { activePlan, fetchPlans } = usePlanStore();
  const { formatDistance, units, getUnitLabel } = useUnits();

  const [weeklyData, setWeeklyData] = useState<Array<{ week: string; planned: number; completed: number }>>([]);
  const [stats, setStats] = useState({
    totalDistance: 0,
    totalRuns: 0,
    avgPace: '—',
    longestRun: 0,
    compliance: 0,
    currentStreak: 0,
    easyRunCompliance: 0,
    workoutCompliance: 0,
    longRunCompliance: 0,
  });

  const [trainingLoad, setTrainingLoad] = useState({
    ratio: 0,
    status: 'optimal' as 'low' | 'optimal' | 'high' | 'very_high',
    recommendation: '',
  });

  interface Achievement {
    id: string;
    icon: string;
    iconColor: string;
    title: string;
    date: string;
  }

  const [achievements, setAchievements] = useState<Achievement[]>([]);

  const loadAnalytics = useCallback(async () => {
    if (!activePlan) return;
    try {
      const [volumeRes, complianceRes, paceRes, checkInRes, loadRes] = await Promise.all([
        api.getVolumeAnalytics('month'),
        api.getComplianceAnalytics(),
        api.getTrainingPaces(),
        api.getCheckInStreak(),
        api.getTrainingLoad(),
      ]);

      const weeks = (volumeRes.data?.data || []).slice(-6);
      setWeeklyData(
        weeks.map((w: any, idx: number) => ({
          week: `W${Math.max(1, weeks.length - 5 + idx)}`,
          planned: w.plannedKm || 0,
          completed: w.actualKm || 0,
        }))
      );

      const compliance = Math.round((complianceRes.data?.complianceRate || 0) * 100);
      const totalRuns = complianceRes.data?.workoutsCompleted || 0;
      const byType = complianceRes.data?.byType || {};

      // Get average pace from pace analytics
      const avgPaceMinPerKm = paceRes.data?.easy?.avg || null;
      const avgPaceFormatted = avgPaceMinPerKm
        ? `${Math.floor(avgPaceMinPerKm)}:${Math.round((avgPaceMinPerKm % 1) * 60).toString().padStart(2, '0')}`
        : '—';

      // Get longest run
      const longestRun = volumeRes.data?.longestRunKm || 0;

      setStats({
        totalDistance: Math.round((volumeRes.data?.totals?.actualKm || 0) * 10) / 10,
        totalRuns,
        avgPace: avgPaceFormatted,
        longestRun,
        compliance,
        currentStreak: checkInRes.data?.currentStreak || 0,
        easyRunCompliance: Math.round((byType.easy || 0) * 100),
        workoutCompliance: Math.round((byType.workout || 0) * 100),
        longRunCompliance: Math.round((byType.long_run || 0) * 100),
      });

      // Set training load
      setTrainingLoad({
        ratio: loadRes.data?.ratio || 0,
        status: loadRes.data?.status || 'optimal',
        recommendation: loadRes.data?.recommendation || '',
      });

      // Calculate achievements
      const newAchievements: Achievement[] = [];

      // Distance milestones
      const totalKm = volumeRes.data?.totals?.actualKm || 0;
      if (totalKm >= 100) {
        newAchievements.push({
          id: 'distance-100km',
          icon: 'navigate',
          iconColor: Colors.primary,
          title: `${Math.round(totalKm)}km Total Distance`,
          date: format(new Date(), 'MMM d, yyyy'),
        });
      }

      // Weekly volume achievements
      const weeklyVolumes = volumeRes.data?.data || [];
      const highestWeek = weeklyVolumes.reduce((max: any, week: any) =>
        (week.actualKm || 0) > (max.actualKm || 0) ? week : max,
        { actualKm: 0, date: null }
      );
      if (highestWeek.actualKm >= 50) {
        newAchievements.push({
          id: 'weekly-50km',
          icon: 'ribbon',
          iconColor: Colors.longRun,
          title: `${Math.round(highestWeek.actualKm)}km Week`,
          date: highestWeek.date ? format(new Date(highestWeek.date), 'MMM d, yyyy') : 'Recently',
        });
      }

      // Workout completion milestones
      if (totalRuns >= 10) {
        const milestones = [100, 75, 50, 25, 10];
        const milestone = milestones.find(m => totalRuns >= m) || 10;
        newAchievements.push({
          id: 'workouts-completed',
          icon: 'checkmark-done',
          iconColor: Colors.success,
          title: `${milestone} Workouts Completed`,
          date: format(new Date(), 'MMM d, yyyy'),
        });
      }

      // Check-in streak achievements
      const currentStreak = checkInRes.data?.currentStreak || 0;
      if (currentStreak >= 7) {
        const streakMilestones = [30, 21, 14, 7];
        const streakMilestone = streakMilestones.find(m => currentStreak >= m) || 7;
        newAchievements.push({
          id: 'checkin-streak',
          icon: 'flame',
          iconColor: Colors.workout,
          title: `${streakMilestone}-Day Check-in Streak`,
          date: format(new Date(), 'MMM d, yyyy'),
        });
      }

      // High compliance achievement
      if (compliance >= 90) {
        newAchievements.push({
          id: 'high-compliance',
          icon: 'star',
          iconColor: Colors.primary,
          title: `${compliance}% Plan Compliance`,
          date: format(new Date(), 'MMM d, yyyy'),
        });
      }

      // Longest run achievement
      if (longestRun >= 10) {
        newAchievements.push({
          id: 'longest-run',
          icon: 'trophy',
          iconColor: Colors.longRun,
          title: `${formatDistance(longestRun)} Longest Run`,
          date: format(new Date(), 'MMM d, yyyy'),
        });
      }

      // Sort by most impressive first and take top 3
      setAchievements(newAchievements.slice(0, 3));
    } catch (error) {
      console.error('Failed to load analytics:', error);
      // Keep UI usable even if analytics fails
    }
  }, [activePlan, formatDistance]);

  useEffect(() => {
    (async () => {
      await fetchPlans();
      await loadAnalytics();
    })();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchPlans();
    await loadAnalytics();
    setRefreshing(false);
  }, [fetchPlans, loadAnalytics]);

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <View style={styles.emptyIconContainer}>
        <Ionicons name="stats-chart-outline" size={64} color={Colors.textTertiary} />
      </View>
      <Text style={styles.emptyTitle}>No Progress Yet</Text>
      <Text style={styles.emptyDescription}>
        Start training to see your progress and statistics here.
      </Text>
    </View>
  );

  if (!activePlan) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.title}>Progress</Text>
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
          <Text style={styles.title}>Progress</Text>
          <TouchableOpacity style={styles.filterButton}>
            <Text style={styles.filterText}>Last 6 weeks</Text>
            <Ionicons name="chevron-down" size={16} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Summary Stats */}
        <View style={styles.summaryGrid}>
          <View style={styles.summaryCard}>
            <Ionicons name="navigate" size={24} color={Colors.primary} />
            <Text style={styles.summaryValue}>{formatDistance(stats.totalDistance)}</Text>
            <Text style={styles.summaryLabel}>Total Distance</Text>
          </View>
          <View style={styles.summaryCard}>
            <Ionicons name="footsteps" size={24} color={Colors.easy} />
            <Text style={styles.summaryValue}>{stats.totalRuns}</Text>
            <Text style={styles.summaryLabel}>Runs</Text>
          </View>
          <View style={styles.summaryCard}>
            <Ionicons name="speedometer" size={24} color={Colors.workout} />
            <Text style={styles.summaryValue}>{stats.avgPace}</Text>
            <Text style={styles.summaryLabel}>Avg Pace /{getUnitLabel()}</Text>
          </View>
          <View style={styles.summaryCard}>
            <Ionicons name="trophy" size={24} color={Colors.longRun} />
            <Text style={styles.summaryValue}>{formatDistance(stats.longestRun)}</Text>
            <Text style={styles.summaryLabel}>Longest Run</Text>
          </View>
        </View>

        {/* Weekly Volume Chart */}
        <WeeklyVolumeChart data={weeklyData} />

        {/* Race Predictions Card */}
        <TouchableOpacity
          style={styles.racePredictionsCard}
          onPress={() => router.push('/race-predictions')}
        >
          <View style={styles.racePredictionsLeft}>
            <View style={styles.racePredictionsIcon}>
              <Ionicons name="trophy" size={24} color={Colors.primary} />
            </View>
            <View>
              <Text style={styles.racePredictionsTitle}>Race Predictions</Text>
              <Text style={styles.racePredictionsSubtitle}>
                See your predicted race times
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={20} color={Colors.textTertiary} />
        </TouchableOpacity>

        {/* Compliance Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Plan Compliance</Text>
          <View style={styles.complianceCard}>
            <View style={styles.complianceHeader}>
              <View style={styles.complianceScore}>
                <Text style={styles.complianceValue}>{stats.compliance}%</Text>
                <Text style={styles.complianceLabel}>Overall</Text>
              </View>
              <View style={styles.streakContainer}>
                <Ionicons name="flame" size={24} color={Colors.workout} />
                <Text style={styles.streakValue}>{stats.currentStreak}</Text>
                <Text style={styles.streakLabel}>day streak</Text>
              </View>
            </View>

            <View style={styles.complianceBreakdown}>
              <ProgressBar
                label="Easy Runs"
                value={stats.easyRunCompliance}
                maxValue={100}
                color={Colors.easy}
                showPercentage
              />
              <ProgressBar
                label="Workouts"
                value={stats.workoutCompliance}
                maxValue={100}
                color={Colors.workout}
                showPercentage
              />
              <ProgressBar
                label="Long Runs"
                value={stats.longRunCompliance}
                maxValue={100}
                color={Colors.longRun}
                showPercentage
              />
            </View>
          </View>
        </View>

        {/* Training Load */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Training Load</Text>
          <View style={styles.loadCard}>
            <View style={styles.loadHeader}>
              <Text style={styles.loadTitle}>Acute:Chronic Ratio</Text>
              <View
                style={[
                  styles.loadBadge,
                  {
                    backgroundColor:
                      trainingLoad.status === 'optimal'
                        ? Colors.success + '20'
                        : trainingLoad.status === 'low'
                        ? Colors.info + '20'
                        : Colors.warning + '20',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.loadBadgeText,
                    {
                      color:
                        trainingLoad.status === 'optimal'
                          ? Colors.success
                          : trainingLoad.status === 'low'
                          ? Colors.info
                          : Colors.warning,
                    },
                  ]}
                >
                  {trainingLoad.status.charAt(0).toUpperCase() + trainingLoad.status.slice(1).replace('_', ' ')}
                </Text>
              </View>
            </View>
            <View style={styles.loadGauge}>
              <View style={styles.loadGaugeTrack}>
                <View style={styles.loadGaugeZone1} />
                <View style={styles.loadGaugeZone2} />
                <View style={styles.loadGaugeZone3} />
              </View>
              <View
                style={[
                  styles.loadGaugeIndicator,
                  {
                    left: `${Math.min(95, Math.max(5, (trainingLoad.ratio / 2) * 100))}%`,
                  },
                ]}
              />
            </View>
            <View style={styles.loadLabels}>
              <Text style={styles.loadLabelText}>Under</Text>
              <Text style={styles.loadLabelText}>Optimal</Text>
              <Text style={styles.loadLabelText}>Over</Text>
            </View>
            <Text style={styles.loadValue}>{trainingLoad.ratio.toFixed(2)}</Text>
            <Text style={styles.loadDescription}>
              {trainingLoad.recommendation || 'Complete more workouts to see your training load.'}
            </Text>
          </View>
        </View>

        {/* Recent Achievements */}
        {achievements.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent Achievements</Text>
            <View style={styles.achievementsList}>
              {achievements.map((achievement) => (
                <View key={achievement.id} style={styles.achievementItem}>
                  <View style={[styles.achievementIcon, { backgroundColor: achievement.iconColor + '20' }]}>
                    <Ionicons name={achievement.icon as any} size={20} color={achievement.iconColor} />
                  </View>
                  <View style={styles.achievementContent}>
                    <Text style={styles.achievementTitle}>{achievement.title}</Text>
                    <Text style={styles.achievementDate}>{achievement.date}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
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
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  title: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.full,
  },
  filterText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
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
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  summaryCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  summaryValue: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginTop: Spacing.sm,
  },
  summaryLabel: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  section: {
    marginTop: Spacing.lg,
  },
  sectionTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  complianceCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  complianceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  complianceScore: {
    alignItems: 'flex-start',
  },
  complianceValue: {
    fontSize: FontSize.xxxl,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  complianceLabel: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  streakContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.workout + '10',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
  },
  streakValue: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.workout,
  },
  streakLabel: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  complianceBreakdown: {
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  loadCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  loadHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  loadTitle: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.textPrimary,
  },
  loadBadge: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.full,
  },
  loadBadgeText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },
  loadGauge: {
    height: 24,
    position: 'relative',
    marginBottom: Spacing.xs,
  },
  loadGaugeTrack: {
    flexDirection: 'row',
    height: 8,
    borderRadius: BorderRadius.full,
    overflow: 'hidden',
    marginTop: 8,
  },
  loadGaugeZone1: {
    flex: 1,
    backgroundColor: Colors.info,
  },
  loadGaugeZone2: {
    flex: 1,
    backgroundColor: Colors.success,
  },
  loadGaugeZone3: {
    flex: 1,
    backgroundColor: Colors.error,
  },
  loadGaugeIndicator: {
    position: 'absolute',
    top: 0,
    width: 4,
    height: 24,
    backgroundColor: Colors.textPrimary,
    borderRadius: 2,
    marginLeft: -2,
  },
  loadLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  loadLabelText: {
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
  },
  loadValue: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  loadDescription: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },
  achievementsList: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  achievementItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  achievementIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  achievementContent: {
    flex: 1,
  },
  achievementTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textPrimary,
  },
  achievementDate: {
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  racePredictionsCard: {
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
  racePredictionsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  racePredictionsIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary + '20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  racePredictionsTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  racePredictionsSubtitle: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: 2,
  },
});
