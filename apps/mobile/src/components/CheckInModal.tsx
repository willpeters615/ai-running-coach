import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight } from '../constants';
import { SORENESS_SCALE, SORENESS_LOCATIONS, RPE_SCALE } from '@ai-running-coach/shared-types';

// Safe haptics helper
const triggerHaptics = (style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) => {
  if (Platform.OS !== 'web') {
    Haptics.impactAsync(style);
  }
};

interface CheckInModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (data: CheckInData) => Promise<void>;
  showRPE?: boolean;
}

export interface CheckInData {
  rpe?: number;
  sleepQuality?: 'poor' | 'fair' | 'good' | 'excellent';
  sleepHours?: number;
  soreness?: number;
  sorenessLocation?: string[];
  energyLevel?: number;
  notes?: string;
}

const SLEEP_OPTIONS = [
  { value: 'poor', label: 'Poor', icon: 'sad-outline' },
  { value: 'fair', label: 'Fair', icon: 'remove-outline' },
  { value: 'good', label: 'Good', icon: 'happy-outline' },
  { value: 'excellent', label: 'Great', icon: 'sunny-outline' },
] as const;

export function CheckInModal({ visible, onClose, onSubmit, showRPE = false }: CheckInModalProps) {
  const [step, setStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkInData, setCheckInData] = useState<CheckInData>({});

  const totalSteps = showRPE ? 4 : 3;

  const handleClose = () => {
    setStep(0);
    setCheckInData({});
    onClose();
  };

  const handleNext = () => {
    triggerHaptics();
    if (step < totalSteps - 1) {
      setStep(step + 1);
    }
  };

  const handleBack = () => {
    triggerHaptics();
    if (step > 0) {
      setStep(step - 1);
    }
  };

  const handleSubmit = async () => {
    triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);
    setIsSubmitting(true);
    try {
      await onSubmit(checkInData);
      handleClose();
    } catch (error) {
      console.error('Failed to submit check-in:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateData = (key: keyof CheckInData, value: any) => {
    triggerHaptics();
    setCheckInData(prev => ({ ...prev, [key]: value }));
  };

  const renderSleepStep = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>How did you sleep?</Text>
      <Text style={styles.stepSubtitle}>Quality matters for recovery</Text>

      <View style={styles.optionsGrid}>
        {SLEEP_OPTIONS.map(option => (
          <TouchableOpacity
            key={option.value}
            style={[
              styles.optionCard,
              checkInData.sleepQuality === option.value && styles.optionCardSelected,
            ]}
            onPress={() => updateData('sleepQuality', option.value)}
          >
            <Ionicons
              name={option.icon as any}
              size={32}
              color={checkInData.sleepQuality === option.value ? Colors.primary : Colors.textSecondary}
            />
            <Text style={[
              styles.optionLabel,
              checkInData.sleepQuality === option.value && styles.optionLabelSelected,
            ]}>
              {option.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.sleepHoursContainer}>
        <Text style={styles.inputLabel}>Hours of sleep</Text>
        <View style={styles.sleepHoursRow}>
          {[5, 6, 7, 8, 9].map(hours => (
            <TouchableOpacity
              key={hours}
              style={[
                styles.hoursButton,
                checkInData.sleepHours === hours && styles.hoursButtonSelected,
              ]}
              onPress={() => updateData('sleepHours', hours)}
            >
              <Text style={[
                styles.hoursText,
                checkInData.sleepHours === hours && styles.hoursTextSelected,
              ]}>
                {hours}h
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </View>
  );

  const renderSorenessStep = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>How's your body feeling?</Text>
      <Text style={styles.stepSubtitle}>Rate your overall soreness</Text>

      <View style={styles.scaleContainer}>
        {[1, 2, 3, 4, 5].map(level => (
          <TouchableOpacity
            key={level}
            style={[
              styles.scaleButton,
              checkInData.soreness === level && styles.scaleButtonSelected,
              level <= 2 && styles.scaleGreen,
              level === 3 && styles.scaleYellow,
              level >= 4 && styles.scaleRed,
            ]}
            onPress={() => updateData('soreness', level)}
          >
            <Text style={[
              styles.scaleNumber,
              checkInData.soreness === level && styles.scaleNumberSelected,
            ]}>
              {level}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {checkInData.soreness && (
        <Text style={styles.scaleDescription}>
          {SORENESS_SCALE[checkInData.soreness]}
        </Text>
      )}

      {checkInData.soreness && checkInData.soreness >= 3 && (
        <View style={styles.locationSection}>
          <Text style={styles.inputLabel}>Where do you feel it?</Text>
          <View style={styles.locationGrid}>
            {SORENESS_LOCATIONS.map(location => {
              const isSelected = checkInData.sorenessLocation?.includes(location);
              return (
                <TouchableOpacity
                  key={location}
                  style={[styles.locationChip, isSelected && styles.locationChipSelected]}
                  onPress={() => {
                    const current = checkInData.sorenessLocation || [];
                    const updated = isSelected
                      ? current.filter(l => l !== location)
                      : [...current, location];
                    updateData('sorenessLocation', updated);
                  }}
                >
                  <Text style={[styles.locationText, isSelected && styles.locationTextSelected]}>
                    {location.replace(/_/g, ' ')}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );

  const renderEnergyStep = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>Energy level today?</Text>
      <Text style={styles.stepSubtitle}>How ready do you feel for activity?</Text>

      <View style={styles.energyContainer}>
        {[1, 2, 3, 4, 5].map(level => (
          <TouchableOpacity
            key={level}
            style={[
              styles.energyButton,
              checkInData.energyLevel === level && styles.energyButtonSelected,
            ]}
            onPress={() => updateData('energyLevel', level)}
          >
            <Ionicons
              name={level <= 2 ? 'battery-dead' : level <= 4 ? 'battery-half' : 'battery-full'}
              size={24}
              color={checkInData.energyLevel === level ? Colors.primary : Colors.textSecondary}
            />
            <Text style={[
              styles.energyText,
              checkInData.energyLevel === level && styles.energyTextSelected,
            ]}>
              {level === 1 ? 'Exhausted' : level === 2 ? 'Tired' : level === 3 ? 'Normal' : level === 4 ? 'Good' : 'Great'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.notesSection}>
        <Text style={styles.inputLabel}>Any notes? (optional)</Text>
        <TextInput
          style={styles.notesInput}
          placeholder="How are you feeling overall?"
          placeholderTextColor={Colors.textTertiary}
          multiline
          numberOfLines={3}
          value={checkInData.notes || ''}
          onChangeText={(text) => updateData('notes', text)}
        />
      </View>
    </View>
  );

  const renderRPEStep = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>How hard was today's workout?</Text>
      <Text style={styles.stepSubtitle}>Rate of Perceived Exertion (1-10)</Text>

      <View style={styles.rpeContainer}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(level => (
          <TouchableOpacity
            key={level}
            style={[
              styles.rpeButton,
              checkInData.rpe === level && styles.rpeButtonSelected,
              level <= 3 && styles.rpeGreen,
              level >= 4 && level <= 6 && styles.rpeYellow,
              level >= 7 && styles.rpeRed,
            ]}
            onPress={() => updateData('rpe', level)}
          >
            <Text style={[
              styles.rpeNumber,
              checkInData.rpe === level && styles.rpeNumberSelected,
            ]}>
              {level}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {checkInData.rpe && (
        <Text style={styles.scaleDescription}>
          {RPE_SCALE[checkInData.rpe]}
        </Text>
      )}
    </View>
  );

  const getCurrentStep = () => {
    if (showRPE) {
      switch (step) {
        case 0: return renderRPEStep();
        case 1: return renderSleepStep();
        case 2: return renderSorenessStep();
        case 3: return renderEnergyStep();
        default: return null;
      }
    } else {
      switch (step) {
        case 0: return renderSleepStep();
        case 1: return renderSorenessStep();
        case 2: return renderEnergyStep();
        default: return null;
      }
    }
  };

  const canProceed = () => {
    if (showRPE && step === 0) return !!checkInData.rpe;
    const adjustedStep = showRPE ? step - 1 : step;
    switch (adjustedStep) {
      case 0: return !!checkInData.sleepQuality;
      case 1: return !!checkInData.soreness;
      case 2: return !!checkInData.energyLevel;
      default: return true;
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color={Colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Daily Check-in</Text>
          <View style={styles.closeButton} />
        </View>

        <View style={styles.progressContainer}>
          {Array.from({ length: totalSteps }).map((_, i) => (
            <View
              key={i}
              style={[
                styles.progressDot,
                i <= step && styles.progressDotActive,
              ]}
            />
          ))}
        </View>

        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
          {getCurrentStep()}
        </ScrollView>

        <View style={styles.footer}>
          {step > 0 && (
            <TouchableOpacity style={styles.backButton} onPress={handleBack}>
              <Ionicons name="arrow-back" size={20} color={Colors.textSecondary} />
              <Text style={styles.backButtonText}>Back</Text>
            </TouchableOpacity>
          )}
          <View style={styles.footerSpacer} />
          {step < totalSteps - 1 ? (
            <TouchableOpacity
              style={[styles.nextButton, !canProceed() && styles.buttonDisabled]}
              onPress={handleNext}
              disabled={!canProceed()}
            >
              <Text style={styles.nextButtonText}>Next</Text>
              <Ionicons name="arrow-forward" size={20} color={Colors.textInverse} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.submitButton, !canProceed() && styles.buttonDisabled]}
              onPress={handleSubmit}
              disabled={!canProceed() || isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator color={Colors.textInverse} />
              ) : (
                <>
                  <Text style={styles.submitButtonText}>Submit</Text>
                  <Ionicons name="checkmark" size={20} color={Colors.textInverse} />
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  progressContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.surfaceSecondary,
  },
  progressDotActive: {
    backgroundColor: Colors.primary,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.lg,
  },
  stepContent: {
    flex: 1,
  },
  stepTitle: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
    textAlign: 'center',
  },
  stepSubtitle: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    marginBottom: Spacing.xl,
    textAlign: 'center',
  },
  optionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  optionCard: {
    width: 80,
    height: 80,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  optionCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '10',
  },
  optionLabel: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  optionLabelSelected: {
    color: Colors.primary,
    fontWeight: FontWeight.semibold,
  },
  sleepHoursContainer: {
    marginTop: Spacing.md,
  },
  inputLabel: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  sleepHoursRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  hoursButton: {
    width: 50,
    height: 50,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hoursButtonSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '10',
  },
  hoursText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
  },
  hoursTextSelected: {
    color: Colors.primary,
  },
  scaleContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  scaleButton: {
    width: 50,
    height: 50,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleButtonSelected: {
    borderWidth: 3,
  },
  scaleGreen: {
    borderColor: Colors.success,
  },
  scaleYellow: {
    borderColor: Colors.warning,
  },
  scaleRed: {
    borderColor: Colors.error,
  },
  scaleNumber: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
  },
  scaleNumberSelected: {
    color: Colors.textPrimary,
  },
  scaleDescription: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  locationSection: {
    marginTop: Spacing.lg,
  },
  locationGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  locationChip: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  locationChipSelected: {
    backgroundColor: Colors.primary + '20',
    borderColor: Colors.primary,
  },
  locationText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textTransform: 'capitalize',
  },
  locationTextSelected: {
    color: Colors.primary,
    fontWeight: FontWeight.semibold,
  },
  energyContainer: {
    gap: Spacing.sm,
  },
  energyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 2,
    borderColor: Colors.border,
    gap: Spacing.md,
  },
  energyButtonSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '10',
  },
  energyText: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
  },
  energyTextSelected: {
    color: Colors.primary,
    fontWeight: FontWeight.semibold,
  },
  notesSection: {
    marginTop: Spacing.xl,
  },
  notesInput: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  rpeContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  rpeButton: {
    width: 50,
    height: 50,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rpeButtonSelected: {
    borderWidth: 3,
  },
  rpeGreen: {
    borderColor: Colors.success,
  },
  rpeYellow: {
    borderColor: Colors.warning,
  },
  rpeRed: {
    borderColor: Colors.error,
  },
  rpeNumber: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
  },
  rpeNumberSelected: {
    color: Colors.textPrimary,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    paddingBottom: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
  },
  backButtonText: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
  },
  footerSpacer: {
    flex: 1,
  },
  nextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.md,
    gap: Spacing.sm,
  },
  nextButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textInverse,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.success,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.md,
    gap: Spacing.sm,
  },
  submitButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textInverse,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});
