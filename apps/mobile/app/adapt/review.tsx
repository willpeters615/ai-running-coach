import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { format } from 'date-fns';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight, WorkoutTypeConfig } from '../../src/constants';
import { api } from '../../src/lib/api';
import { usePlanStore } from '../../src/stores/planStore';
import { Platform } from 'react-native';

const triggerHaptics = (style: Haptics.ImpactFeedbackStyle) => {
  if (Platform.OS !== 'web') {
    Haptics.impactAsync(style);
  }
};

export default function AdaptReviewScreen() {
  const params = useLocalSearchParams();
  const { adaptationId, rationale, actions: actionsParam } = params;

  const [isApplying, setIsApplying] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const { fetchTodayWorkout, fetchPlanDays } = usePlanStore();

  const actions = (() => {
    if (!actionsParam) return [];
    try {
      const parsed = JSON.parse(actionsParam as string);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  })();

  const buildActionDescription = (action: any) => {
    const reason = action.reason ? ` (${action.reason})` : '';
    switch (action.type || action.operation) {
      case 'reduce_volume':
        return `Reduce volume by ${action.percent || 0}%${reason}`;
      case 'increase_volume':
        return `Increase volume by ${action.percent || 0}%${reason}`;
      case 'swap':
        return `Swap ${action.from || 'workout'} → ${action.to || 'easy'}${reason}`;
      case 'insert_rest':
        return `Insert rest day${reason}`;
      case 'remove_workout':
        return `Remove workout${reason}`;
      case 'modify_intensity':
        return `Adjust intensity${reason}`;
      default:
        return action.description || action.reason || 'Update training plan';
    }
  };

  const normalizedActions = actions.map((action: any) => ({
    ...action,
    type: action.type || action.operation || 'modify',
    description: action.description || buildActionDescription(action),
  }));

  const handleApply = async () => {
    triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);

    Alert.alert(
      'Apply Adaptation',
      'This will modify your training plan. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Apply',
          style: 'default',
          onPress: async () => {
            setIsApplying(true);
            try {
              await api.applyAdaptation(adaptationId as string);

              // Refresh plan data
              await Promise.all([fetchTodayWorkout(), fetchPlanDays()]);

              triggerHaptics(Haptics.ImpactFeedbackStyle.Success);
              Alert.alert(
                'Plan Updated',
                'Your training plan has been successfully adapted.',
                [
                  {
                    text: 'OK',
                    onPress: () => router.replace('/(tabs)'),
                  },
                ]
              );
            } catch (error: any) {
              console.error('Failed to apply adaptation:', error);
              Alert.alert('Error', error.message || 'Failed to apply adaptation. Please try again.');
              setIsApplying(false);
            }
          },
        },
      ]
    );
  };

  const handleReject = async () => {
    triggerHaptics(Haptics.ImpactFeedbackStyle.Light);

    Alert.alert(
      'Reject Adaptation',
      'Are you sure? You can request a new adaptation anytime.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: async () => {
            setIsRejecting(true);
            try {
              await api.rejectAdaptation(adaptationId as string);
              router.back();
            } catch (error) {
              console.error('Failed to reject adaptation:', error);
              setIsRejecting(false);
            }
          },
        },
      ]
    );
  };

  const renderActionIcon = (type: string) => {
    switch (type) {
      case 'swap':
        return { icon: 'swap-horizontal', color: Colors.info };
      case 'reduce_volume':
        return { icon: 'trending-down', color: Colors.warning };
      case 'increase_volume':
        return { icon: 'trending-up', color: Colors.success };
      case 'insert_rest':
        return { icon: 'bed', color: Colors.rest };
      case 'remove_workout':
        return { icon: 'close-circle', color: Colors.error };
      case 'modify_intensity':
        return { icon: 'create', color: Colors.warning };
      default:
        return { icon: 'flash', color: Colors.primary };
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => {
            triggerHaptics(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
          disabled={isApplying || isRejecting}
        >
          <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Review Adaptation</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Coach Rationale */}
        <View style={styles.rationaleCard}>
          <View style={styles.coachAvatar}>
            <Ionicons name="fitness" size={24} color={Colors.textInverse} />
          </View>
          <View style={styles.rationaleContent}>
            <Text style={styles.rationaleTitle}>Coach's Analysis</Text>
            <Text style={styles.rationaleText}>{rationale}</Text>
          </View>
        </View>

        {/* Proposed Changes */}
        <View style={styles.changesSection}>
          <Text style={styles.sectionTitle}>Proposed Changes</Text>
          <Text style={styles.sectionSubtitle}>
            {actions.length} {actions.length === 1 ? 'change' : 'changes'} to your training plan
          </Text>

          <View style={styles.actionsList}>
            {normalizedActions.map((action: any, index: number) => {
              const iconInfo = renderActionIcon(action.type);
              const workoutConfig = action.workout
                ? WorkoutTypeConfig[action.workout.workoutType as keyof typeof WorkoutTypeConfig]
                : null;

              return (
                <View key={index} style={styles.actionCard}>
                  <View style={[styles.actionIcon, { backgroundColor: iconInfo.color + '20' }]}>
                    <Ionicons name={iconInfo.icon as any} size={20} color={iconInfo.color} />
                  </View>
                  <View style={styles.actionContent}>
                    <Text style={styles.actionType}>
                      {action.type.charAt(0).toUpperCase() + action.type.slice(1).replace('_', ' ')}
                    </Text>
                    {action.date && (
                      <Text style={styles.actionDate}>
                        {format(new Date(action.date), 'EEE, MMM d')}
                      </Text>
                    )}
                    <Text style={styles.actionDescription}>{action.description}</Text>
                    {action.workout && (
                      <View style={styles.workoutPreview}>
                        <View
                          style={[
                            styles.workoutDot,
                            { backgroundColor: workoutConfig?.color || Colors.primary },
                          ]}
                        />
                        <Text style={styles.workoutName}>{action.workout.name}</Text>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Impact Summary */}
        <View style={styles.impactCard}>
          <View style={styles.impactHeader}>
            <Ionicons name="analytics" size={20} color={Colors.primary} />
            <Text style={styles.impactTitle}>Expected Impact</Text>
          </View>
          <View style={styles.impactItems}>
            <View style={styles.impactItem}>
              <Ionicons name="arrow-down" size={16} color={Colors.success} />
              <Text style={styles.impactText}>Reduced training stress</Text>
            </View>
            <View style={styles.impactItem}>
              <Ionicons name="shield-checkmark" size={16} color={Colors.success} />
              <Text style={styles.impactText}>Lower injury risk</Text>
            </View>
            <View style={styles.impactItem}>
              <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
              <Text style={styles.impactText}>Maintained progress toward goal</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Footer Actions */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.rejectButton, isRejecting && styles.buttonDisabled]}
          onPress={handleReject}
          disabled={isApplying || isRejecting}
        >
          {isRejecting ? (
            <ActivityIndicator size="small" color={Colors.textSecondary} />
          ) : (
            <Text style={styles.rejectButtonText}>Reject</Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.applyButton, isApplying && styles.buttonDisabled]}
          onPress={handleApply}
          disabled={isApplying || isRejecting}
        >
          {isApplying ? (
            <ActivityIndicator size="small" color={Colors.textInverse} />
          ) : (
            <>
              <Text style={styles.applyButtonText}>Apply Changes</Text>
              <Ionicons name="checkmark" size={20} color={Colors.textInverse} />
            </>
          )}
        </TouchableOpacity>
      </View>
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  rationaleCard: {
    flexDirection: 'row',
    gap: Spacing.md,
    backgroundColor: Colors.primary + '10',
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.primary + '30',
  },
  coachAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rationaleContent: {
    flex: 1,
  },
  rationaleTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  rationaleText: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  changesSection: {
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
  actionsList: {
    gap: Spacing.sm,
  },
  actionCard: {
    flexDirection: 'row',
    gap: Spacing.md,
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionContent: {
    flex: 1,
  },
  actionType: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  actionDate: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  actionDescription: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  workoutPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  workoutDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  workoutName: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    fontWeight: FontWeight.medium,
  },
  impactCard: {
    backgroundColor: Colors.success + '10',
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.success + '30',
  },
  impactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  impactTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  impactItems: {
    gap: Spacing.sm,
  },
  impactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  impactText: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  rejectButton: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.surfaceSecondary,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
  },
  rejectButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
  },
  applyButton: {
    flex: 2,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
  },
  applyButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textInverse,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
