import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight } from '../src/constants';
import { api } from '../src/lib/api';

const triggerHaptics = (style: Haptics.ImpactFeedbackStyle) => {
  if (Platform.OS !== 'web') {
    Haptics.impactAsync(style);
  }
};

interface RacePrediction {
  distance: string;
  time: string;
  pace: string;
}

export default function RacePredictionsScreen() {
  const [isLoading, setIsLoading] = useState(true);
  const [vdot, setVdot] = useState<number | null>(null);
  const [predictions, setPredictions] = useState<RacePrediction[]>([]);
  const [vdotHistory, setVdotHistory] = useState<Array<{ date: string; vdot: number; source: string }>>([]);

  useEffect(() => {
    loadFitnessData();
  }, []);

  const loadFitnessData = async () => {
    setIsLoading(true);
    try {
      const response = await api.getFitnessAnalytics();

      const currentVDOT = response.data?.currentVDOT;
      const predictedTimes = response.data?.predictedTimes;
      const history = response.data?.vdotHistory || [];

      setVdot(currentVDOT);
      setVdotHistory(history);

      if (predictedTimes) {
        const predictionsList: RacePrediction[] = [
          { distance: '5K', time: predictedTimes['5k'] || '—', pace: calculatePace(5, predictedTimes['5k']) },
          { distance: '10K', time: predictedTimes['10k'] || '—', pace: calculatePace(10, predictedTimes['10k']) },
          { distance: 'Half Marathon', time: predictedTimes.half || '—', pace: calculatePace(21.1, predictedTimes.half) },
          { distance: 'Marathon', time: predictedTimes.marathon || '—', pace: calculatePace(42.2, predictedTimes.marathon) },
        ];
        setPredictions(predictionsList);
      }
    } catch (error) {
      console.error('Failed to load fitness data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const calculatePace = (distanceKm: number, timeStr: string): string => {
    if (!timeStr || timeStr === '—') return '—';

    // Parse time string like "22:30" or "1:45:23"
    const parts = timeStr.split(':').map(Number);
    let totalSeconds = 0;

    if (parts.length === 2) {
      totalSeconds = parts[0] * 60 + parts[1];
    } else if (parts.length === 3) {
      totalSeconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
    }

    const paceSeconds = totalSeconds / distanceKm;
    const paceMin = Math.floor(paceSeconds / 60);
    const paceSec = Math.round(paceSeconds % 60);

    return `${paceMin}:${paceSec.toString().padStart(2, '0')}/km`;
  };

  const getVDOTLevel = (vdot: number): { label: string; color: string; description: string } => {
    if (vdot >= 70) return { label: 'Elite', color: Colors.primary, description: 'World-class performance' };
    if (vdot >= 60) return { label: 'Advanced', color: Colors.success, description: 'Highly competitive' };
    if (vdot >= 50) return { label: 'Intermediate', color: Colors.info, description: 'Strong runner' };
    if (vdot >= 40) return { label: 'Beginner', color: Colors.easy, description: 'Building fitness' };
    return { label: 'Novice', color: Colors.textSecondary, description: 'Starting out' };
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => {
              triggerHaptics(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}
          >
            <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Race Predictions</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!vdot || !predictions.length) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => {
              triggerHaptics(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}
          >
            <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Race Predictions</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.emptyState}>
          <View style={styles.emptyIconContainer}>
            <Ionicons name="trophy-outline" size={64} color={Colors.textTertiary} />
          </View>
          <Text style={styles.emptyTitle}>No Race Data Yet</Text>
          <Text style={styles.emptyDescription}>
            Complete some race efforts or time trials to see your predicted race times.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const vdotLevel = getVDOTLevel(vdot);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => {
            triggerHaptics(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
        >
          <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Race Predictions</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* VDOT Score Card */}
        <View style={styles.vdotCard}>
          <View style={styles.vdotHeader}>
            <Ionicons name="analytics" size={24} color={Colors.primary} />
            <Text style={styles.vdotTitle}>Your VDOT Score</Text>
          </View>
          <View style={styles.vdotScoreContainer}>
            <Text style={styles.vdotScore}>{vdot.toFixed(1)}</Text>
            <View style={[styles.vdotLevelBadge, { backgroundColor: vdotLevel.color + '20' }]}>
              <Text style={[styles.vdotLevelText, { color: vdotLevel.color }]}>
                {vdotLevel.label}
              </Text>
            </View>
          </View>
          <Text style={styles.vdotDescription}>{vdotLevel.description}</Text>

          <View style={styles.vdotInfo}>
            <Ionicons name="information-circle" size={16} color={Colors.textSecondary} />
            <Text style={styles.vdotInfoText}>
              VDOT measures your current running fitness based on recent race performances
            </Text>
          </View>
        </View>

        {/* Predicted Race Times */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Predicted Race Times</Text>
          <Text style={styles.sectionSubtitle}>
            Based on your current fitness level
          </Text>
          <View style={styles.predictionsContainer}>
            {predictions.map((prediction, index) => (
              <View key={index} style={styles.predictionCard}>
                <View style={styles.predictionHeader}>
                  <Text style={styles.predictionDistance}>{prediction.distance}</Text>
                  <Ionicons name="flag" size={20} color={Colors.textSecondary} />
                </View>
                <Text style={styles.predictionTime}>{prediction.time}</Text>
                <Text style={styles.predictionPace}>{prediction.pace}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* VDOT History */}
        {vdotHistory.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Fitness History</Text>
            <View style={styles.historyContainer}>
              {vdotHistory.slice(0, 5).map((entry, index) => (
                <View key={index} style={styles.historyItem}>
                  <View style={styles.historyLeft}>
                    <View style={styles.historyDot} />
                    <View>
                      <Text style={styles.historySource}>{entry.source}</Text>
                      <Text style={styles.historyDate}>{entry.date}</Text>
                    </View>
                  </View>
                  <Text style={styles.historyVdot}>{entry.vdot.toFixed(1)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Training Zones Info */}
        <View style={styles.infoCard}>
          <Ionicons name="bulb" size={24} color={Colors.info} />
          <View style={styles.infoContent}>
            <Text style={styles.infoTitle}>Use These Predictions Wisely</Text>
            <Text style={styles.infoText}>
              These times are estimates based on your current fitness. Actual race performance depends on course
              terrain, weather, pacing strategy, and race-day conditions.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backButton: {
    padding: Spacing.sm,
    marginLeft: -Spacing.sm,
  },
  headerTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xxl,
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
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  vdotCard: {
    backgroundColor: Colors.primary + '10',
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.primary + '30',
  },
  vdotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  vdotTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  vdotScoreContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.sm,
  },
  vdotScore: {
    fontSize: FontSize.xxxl,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  vdotLevelBadge: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.full,
  },
  vdotLevelText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  vdotDescription: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
  },
  vdotInfo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.xs,
    backgroundColor: Colors.surface + '80',
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  vdotInfoText: {
    flex: 1,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  section: {
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  sectionSubtitle: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
  },
  predictionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  predictionCard: {
    flex: 1,
    minWidth: '47%',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  predictionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  predictionDistance: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
  },
  predictionTime: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  predictionPace: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  historyContainer: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  historyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  historyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  historyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
  historySource: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textPrimary,
  },
  historyDate: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  historyVdot: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.primary,
  },
  infoCard: {
    flexDirection: 'row',
    gap: Spacing.md,
    backgroundColor: Colors.info + '10',
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.info + '30',
  },
  infoContent: {
    flex: 1,
  },
  infoTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  infoText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
});
