import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight } from '../../src/constants';
import { api } from '../../src/lib/api';
import { Platform } from 'react-native';

const ADAPTATION_REASONS = [
  {
    id: 'fatigue',
    icon: 'bed-outline',
    title: 'Feeling Fatigued',
    description: 'Reduce volume or intensity to prevent overtraining',
    color: Colors.warning,
  },
  {
    id: 'injury',
    icon: 'medical-outline',
    title: 'Minor Injury/Pain',
    description: 'Modify workouts to allow recovery',
    color: Colors.error,
  },
  {
    id: 'schedule',
    icon: 'calendar-outline',
    title: 'Schedule Conflict',
    description: 'Reschedule or consolidate workouts',
    color: Colors.info,
  },
  {
    id: 'motivation',
    icon: 'battery-dead-outline',
    title: 'Low Motivation',
    description: 'Adjust plan to rebuild momentum',
    color: Colors.textSecondary,
  },
  {
    id: 'too_easy',
    icon: 'trending-up-outline',
    title: 'Plan Too Easy',
    description: 'Increase volume or intensity',
    color: Colors.success,
  },
  {
    id: 'too_hard',
    icon: 'trending-down-outline',
    title: 'Plan Too Hard',
    description: 'Reduce overall training stress',
    color: Colors.warning,
  },
];

const triggerHaptics = (style: Haptics.ImpactFeedbackStyle) => {
  if (Platform.OS !== 'web') {
    Haptics.impactAsync(style);
  }
};

export default function AdaptRequestScreen() {
  const [selectedReason, setSelectedReason] = useState<string | null>(null);
  const [customNote, setCustomNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSelectReason = (reasonId: string) => {
    triggerHaptics(Haptics.ImpactFeedbackStyle.Light);
    setSelectedReason(reasonId);
  };

  const handleSubmit = async () => {
    if (!selectedReason) {
      Alert.alert('Select a Reason', 'Please select why you need to adapt your plan.');
      return;
    }

    triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);
    setIsSubmitting(true);

    try {
      const selectedReasonObj = ADAPTATION_REASONS.find(r => r.id === selectedReason);
      const reasonText = customNote.trim()
        ? `${selectedReasonObj?.title}: ${customNote}`
        : selectedReasonObj?.title;

      const response = await api.requestAdaptation(reasonText);

      if (response.success && response.data) {
        // Navigate to review screen with adaptation data
        router.replace({
          pathname: '/adapt/review',
          params: {
            adaptationId: response.data.id,
            rationale: response.data.rationale,
            actions: JSON.stringify(response.data.actions),
          },
        });
      } else {
        Alert.alert('Error', 'Failed to generate adaptation. Please try again.');
      }
    } catch (error: any) {
      console.error('Adaptation request failed:', error);
      Alert.alert('Error', error.message || 'Failed to request adaptation. Please try again.');
    } finally {
      setIsSubmitting(false);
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
        >
          <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Adapt Your Plan</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Info Banner */}
        <View style={styles.infoBanner}>
          <Ionicons name="information-circle" size={24} color={Colors.primary} />
          <Text style={styles.infoBannerText}>
            Your AI coach will analyze your training and suggest specific adjustments to help you reach your goals safely.
          </Text>
        </View>

        {/* Reason Selection */}
        <Text style={styles.sectionTitle}>Why do you need to adapt?</Text>
        <View style={styles.reasonsGrid}>
          {ADAPTATION_REASONS.map((reason) => (
            <TouchableOpacity
              key={reason.id}
              style={[
                styles.reasonCard,
                selectedReason === reason.id && styles.reasonCardSelected,
              ]}
              onPress={() => handleSelectReason(reason.id)}
              disabled={isSubmitting}
            >
              <View
                style={[
                  styles.reasonIcon,
                  { backgroundColor: reason.color + '20' },
                  selectedReason === reason.id && { backgroundColor: reason.color + '30' },
                ]}
              >
                <Ionicons name={reason.icon as any} size={24} color={reason.color} />
              </View>
              <Text style={styles.reasonTitle}>{reason.title}</Text>
              <Text style={styles.reasonDescription}>{reason.description}</Text>
              {selectedReason === reason.id && (
                <View style={styles.selectedBadge}>
                  <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>

        {/* Custom Note */}
        {selectedReason && (
          <View style={styles.noteSection}>
            <Text style={styles.sectionTitle}>Additional Details (Optional)</Text>
            <TextInput
              style={styles.noteInput}
              placeholder="Add any specific details that might help..."
              placeholderTextColor={Colors.textTertiary}
              value={customNote}
              onChangeText={setCustomNote}
              multiline
              numberOfLines={4}
              maxLength={300}
              editable={!isSubmitting}
            />
            <Text style={styles.characterCount}>{customNote.length}/300</Text>
          </View>
        )}
      </ScrollView>

      {/* Submit Button */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[
            styles.submitButton,
            (!selectedReason || isSubmitting) && styles.submitButtonDisabled,
          ]}
          onPress={handleSubmit}
          disabled={!selectedReason || isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color={Colors.textInverse} />
          ) : (
            <>
              <Text style={styles.submitButtonText}>Get Adaptation Suggestions</Text>
              <Ionicons name="arrow-forward" size={20} color={Colors.textInverse} />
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
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    backgroundColor: Colors.primary + '10',
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.primary + '30',
  },
  infoBannerText: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  sectionTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  reasonsGrid: {
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  reasonCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 2,
    borderColor: Colors.border,
    position: 'relative',
  },
  reasonCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '05',
  },
  reasonIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  reasonTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  reasonDescription: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  selectedBadge: {
    position: 'absolute',
    top: Spacing.md,
    right: Spacing.md,
  },
  noteSection: {
    marginTop: Spacing.md,
  },
  noteInput: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.border,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  characterCount: {
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    textAlign: 'right',
    marginTop: Spacing.xs,
  },
  footer: {
    padding: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  submitButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
  },
  submitButtonDisabled: {
    backgroundColor: Colors.surfaceSecondary,
  },
  submitButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textInverse,
  },
});
