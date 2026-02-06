import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  TextInput,
  Alert,
  Platform,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { format, addWeeks, addMonths, addDays, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, isAfter, isBefore, differenceInWeeks, isToday } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { Colors, Spacing, BorderRadius, FontSize, FontWeight } from '../../src/constants';
import { createLogger } from '../../src/utils/logger';

const log = createLogger('Onboarding');

// Quick-select presets for common training periods
const DATE_PRESETS = [
  { weeks: 8, label: '8 weeks' },
  { weeks: 12, label: '12 weeks' },
  { weeks: 16, label: '16 weeks' },
  { weeks: 20, label: '20 weeks' },
  { weeks: 24, label: '24 weeks' },
];

// Helper to safely trigger haptics (only on native platforms)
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

// Parse time string like "3:45:00" or "45:00" to seconds
const parseTimeToSeconds = (timeStr: string): number | null => {
  const parts = timeStr.split(':').map(p => parseInt(p, 10));
  if (parts.some(isNaN)) return null;

  if (parts.length === 3) {
    // HH:MM:SS
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  } else if (parts.length === 2) {
    // MM:SS
    return parts[0] * 60 + parts[1];
  }
  return null;
};

type Step = 'goal' | 'experience' | 'schedule' | 'goals' | 'preferences' | 'review';

const GOAL_DISTANCES = [
  { id: '5k', label: '5K', description: '3.1 miles', distanceKm: 5, defaultTime: '25:00' },
  { id: '10k', label: '10K', description: '6.2 miles', distanceKm: 10, defaultTime: '55:00' },
  { id: 'half', label: 'Half Marathon', description: '13.1 miles', distanceKm: 21.0975, defaultTime: '2:00:00' },
  { id: 'marathon', label: 'Marathon', description: '26.2 miles', distanceKm: 42.195, defaultTime: '4:15:00' },
];

// Format seconds to time string (HH:MM:SS or MM:SS)
const formatSecondsToTime = (totalSeconds: number): string => {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

// Calculate pace from goal time and distance
const calculatePace = (timeStr: string, distanceId: string, unit: 'km' | 'mi'): string | null => {
  const seconds = parseTimeToSeconds(timeStr);
  if (!seconds) return null;

  const distance = GOAL_DISTANCES.find(d => d.id === distanceId);
  if (!distance) return null;

  const distanceKm = distance.distanceKm;
  const distanceValue = unit === 'mi' ? distanceKm * 0.621371 : distanceKm;

  const paceSeconds = seconds / distanceValue;
  const paceMinutes = Math.floor(paceSeconds / 60);
  const paceSecs = Math.round(paceSeconds % 60);

  return `${paceMinutes}:${paceSecs.toString().padStart(2, '0')}`;
};

const EXPERIENCE_LEVELS = [
  {
    id: 'beginner',
    label: 'Beginner',
    description: 'New to running or returning after a long break',
  },
  {
    id: 'intermediate',
    label: 'Intermediate',
    description: 'Running consistently for 6+ months',
  },
  {
    id: 'advanced',
    label: 'Advanced',
    description: 'Multiple years of training, racing experience',
  },
];

const WORKOUT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function OnboardingScreen() {
  const [currentStep, setCurrentStep] = useState<Step>('goal');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [datePickerMonth, setDatePickerMonth] = useState(new Date());
  const [showYearPicker, setShowYearPicker] = useState(false);
  const dateInputRef = useRef<HTMLInputElement>(null);

  // Unit confirmation modal state
  const [showUnitConfirm, setShowUnitConfirm] = useState(false);
  const [pendingUnit, setPendingUnit] = useState<'km' | 'mi' | null>(null);

  // Form state
  const [units, setUnits] = useState<'km' | 'mi'>('km');
  const [goalDistance, setGoalDistance] = useState<string>('');
  const [goalDate, setGoalDate] = useState<Date>(addWeeks(new Date(), 12));
  const [targetTime, setTargetTime] = useState<string>('');
  const [currentWeeklyDistance, setCurrentWeeklyDistance] = useState<string>('');
  const [longestLongRunDistance, setLongestLongRunDistance] = useState<string>('');
  const [experienceLevel, setExperienceLevel] = useState<string>('');
  const [minWorkoutsPerWeek, setMinWorkoutsPerWeek] = useState<number>(3);
  const [maxWorkoutsPerWeek, setMaxWorkoutsPerWeek] = useState<number>(5);
  const [preferredDays, setPreferredDays] = useState<string[]>(['Tue', 'Thu', 'Sat', 'Sun']);
  const [unavailableDays, setUnavailableDays] = useState<string[]>([]);
  const [hasInjury, setHasInjury] = useState<boolean>(false);
  const [injuryNotes, setInjuryNotes] = useState<string>('');
  const [trainingGoals, setTrainingGoals] = useState<string>('');

  const steps: Step[] = ['goal', 'experience', 'schedule', 'goals', 'preferences', 'review'];
  const currentStepIndex = steps.indexOf(currentStep);

  // Calculate weeks until race for display
  const weeksUntilRace = Math.max(0, differenceInWeeks(goalDate, new Date()));

  // Date picker helpers
  const minDate = new Date();
  const maxDate = addMonths(new Date(), 24);

  // Generate available months for quick navigation
  const availableMonths = Array.from({ length: 25 }, (_, i) => addMonths(new Date(), i));

  const getDaysInMonth = (date: Date) => {
    const start = startOfMonth(date);
    const end = endOfMonth(date);
    return eachDayOfInterval({ start, end });
  };

  const isDateSelectable = (date: Date) => {
    return !isBefore(date, minDate) && !isAfter(date, maxDate);
  };

  // Handle date selection
  const handleDateChange = (event: any) => {
    if (Platform.OS === 'web') {
      const newDate = new Date(event.target.value);
      if (!isNaN(newDate.getTime())) {
        setGoalDate(newDate);
      }
    }
    setShowDatePicker(false);
  };

  const handleNativeDateSelect = (date: Date) => {
    if (isDateSelectable(date)) {
      triggerHaptics();
      setGoalDate(date);
      setShowDatePicker(false);
    }
  };

  const openDatePicker = () => {
    if (Platform.OS === 'web' && dateInputRef.current) {
      dateInputRef.current.showPicker?.();
      dateInputRef.current.click();
    } else {
      setDatePickerMonth(goalDate);
      setShowDatePicker(true);
    }
  };

  const handleClose = () => {
    Alert.alert(
      'Cancel Setup',
      'Are you sure you want to cancel? Your progress will be lost.',
      [
        { text: 'Continue Setup', style: 'cancel' },
        { text: 'Cancel', style: 'destructive', onPress: () => router.back() },
      ]
    );
  };

  const handleNext = () => {
    triggerHaptics();
    const nextIndex = currentStepIndex + 1;
    if (nextIndex < steps.length) {
      setCurrentStep(steps[nextIndex]);
    }
  };

  const handleBack = () => {
    const prevIndex = currentStepIndex - 1;
    if (prevIndex >= 0) {
      setCurrentStep(steps[prevIndex]);
    }
  };

  const handleSubmit = () => {
    triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);

    // Convert day names to day numbers (0 = Sunday, 1 = Monday, etc.)
    const dayNameToNumber: Record<string, number> = {
      'Sun': 0, 'Mon': 1, 'Tue': 2, 'Wed': 3, 'Thu': 4, 'Fri': 5, 'Sat': 6
    };

    // Convert distances to km if user selected miles
    const toKm = (value: number) => units === 'mi' ? value * 1.60934 : value;
    const currentWeeklyKm = toKm(parseFloat(currentWeeklyDistance) || 0);
    const longestLongRunKm = toKm(parseFloat(longestLongRunDistance) || 0);

    const questionnaire = {
      goalDistance,
      goalDate: goalDate.toISOString().split('T')[0], // Just the date part
      goalTimeSeconds: targetTime ? parseTimeToSeconds(targetTime) : null,
      currentWeeklyKm,
      longestLongRunKm,
      experienceLevel,
      workoutsPerWeek: maxWorkoutsPerWeek, // Use max for plan generation
      workoutsPerWeekRange: { min: minWorkoutsPerWeek, max: maxWorkoutsPerWeek },
      preferredWorkoutDays: preferredDays.map(d => dayNameToNumber[d]),
      unavailableDays: unavailableDays.map(d => dayNameToNumber[d]),
      injuryHistory: {
        hasInjuries: hasInjury,
        currentNiggles: hasInjury,
        notes: hasInjury ? injuryNotes : undefined,
      },
      trainingGoals: trainingGoals.trim() || undefined,
      intensityTracking: 'pace' as const,
      terrainAccess: ['road'],
      crossTrainingAvailable: [],
      deviceBrands: ['none' as const],
      units,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };

    // Navigate to the creating screen with questionnaire data
    router.push({
      pathname: '/onboarding/creating',
      params: { questionnaire: JSON.stringify(questionnaire) },
    });
  };

  const toggleDay = (day: string, list: string[], setList: (days: string[]) => void) => {
    triggerHaptics();
    if (list.includes(day)) {
      setList(list.filter(d => d !== day));
    } else {
      setList([...list, day]);
    }
  };

  // Unit change handlers
  const handleUnitSelect = (newUnit: 'km' | 'mi') => {
    log.debug('handleUnitSelect called', { newUnit, current: units });
    if (newUnit === units) {
      log.debug('Same unit selected, no change needed');
      return; // No change needed
    }
    triggerHaptics();
    log.debug('Setting pendingUnit and showing modal', { pendingUnit: newUnit });
    setPendingUnit(newUnit);
    setShowUnitConfirm(true);
    log.debug('showUnitConfirm should now be true');
  };

  const confirmUnitChange = () => {
    log.debug('confirmUnitChange called', { pendingUnit });
    if (pendingUnit) {
      triggerHaptics(Haptics.ImpactFeedbackStyle.Medium);
      log.debug('Setting units', { units: pendingUnit });
      setUnits(pendingUnit);
    }
    setShowUnitConfirm(false);
    setPendingUnit(null);
  };

  const cancelUnitChange = () => {
    log.debug('cancelUnitChange called');
    triggerHaptics();
    setShowUnitConfirm(false);
    setPendingUnit(null);
  };

  const canProceed = () => {
    switch (currentStep) {
      case 'goal':
        return goalDistance && currentWeeklyDistance;
      case 'experience':
        return experienceLevel && longestLongRunDistance;
      case 'schedule':
        return preferredDays.length > 0 && minWorkoutsPerWeek <= maxWorkoutsPerWeek;
      case 'goals':
        return true; // Optional step
      case 'preferences':
        return true;
      case 'review':
        return true;
      default:
        return false;
    }
  };

  const renderDatePickerModal = () => (
    <Modal
      visible={showDatePicker}
      transparent
      animationType="fade"
      onRequestClose={() => setShowDatePicker(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.datePickerModal}>
          {/* Header with selected date summary */}
          <View style={styles.datePickerSummary}>
            <Text style={styles.datePickerSummaryDate}>
              {format(goalDate, 'EEEE, MMMM d, yyyy')}
            </Text>
            <Text style={styles.datePickerSummaryWeeks}>
              {weeksUntilRace} weeks from today
            </Text>
          </View>

          {/* Quick Select Presets */}
          <View style={styles.presetsContainer}>
            <Text style={styles.presetsLabel}>Quick Select</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.presetsScroll}>
              <View style={styles.presetsRow}>
                {DATE_PRESETS.map((preset) => {
                  const presetDate = addWeeks(new Date(), preset.weeks);
                  const isActive = Math.abs(differenceInWeeks(goalDate, presetDate)) < 1;
                  return (
                    <TouchableOpacity
                      key={preset.weeks}
                      style={[styles.presetButton, isActive && styles.presetButtonActive]}
                      onPress={() => {
                        triggerHaptics();
                        const newDate = addWeeks(new Date(), preset.weeks);
                        setGoalDate(newDate);
                        setDatePickerMonth(newDate);
                      }}
                    >
                      <Text style={[styles.presetButtonText, isActive && styles.presetButtonTextActive]}>
                        {preset.label}
                      </Text>
                      <Text style={[styles.presetButtonDate, isActive && styles.presetButtonDateActive]}>
                        {format(presetDate, 'MMM d')}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </View>

          {/* Month/Year Navigation */}
          <View style={styles.datePickerHeader}>
            <TouchableOpacity
              onPress={() => {
                triggerHaptics();
                setDatePickerMonth(addMonths(datePickerMonth, -1));
              }}
              style={styles.monthNavButton}
              disabled={isBefore(addMonths(datePickerMonth, -1), startOfMonth(new Date()))}
            >
              <Ionicons
                name="chevron-back"
                size={24}
                color={isBefore(addMonths(datePickerMonth, -1), startOfMonth(new Date()))
                  ? Colors.textTertiary
                  : Colors.textPrimary
                }
              />
            </TouchableOpacity>

            {/* Tappable Month/Year for quick jump */}
            <TouchableOpacity
              style={styles.monthYearButton}
              onPress={() => {
                triggerHaptics();
                setShowYearPicker(!showYearPicker);
              }}
            >
              <Text style={styles.datePickerTitle}>
                {format(datePickerMonth, 'MMMM yyyy')}
              </Text>
              <Ionicons
                name={showYearPicker ? "chevron-up" : "chevron-down"}
                size={16}
                color={Colors.primary}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                triggerHaptics();
                setDatePickerMonth(addMonths(datePickerMonth, 1));
              }}
              style={styles.monthNavButton}
              disabled={isAfter(addMonths(datePickerMonth, 1), maxDate)}
            >
              <Ionicons
                name="chevron-forward"
                size={24}
                color={isAfter(addMonths(datePickerMonth, 1), maxDate)
                  ? Colors.textTertiary
                  : Colors.textPrimary
                }
              />
            </TouchableOpacity>
          </View>

          {/* Month Quick Jump (collapsible) */}
          {showYearPicker && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.monthPickerScroll}>
              <View style={styles.monthPickerRow}>
                {availableMonths.map((month, index) => {
                  const isCurrentMonth = isSameMonth(month, datePickerMonth);
                  return (
                    <TouchableOpacity
                      key={index}
                      style={[styles.monthPickerButton, isCurrentMonth && styles.monthPickerButtonActive]}
                      onPress={() => {
                        triggerHaptics();
                        setDatePickerMonth(month);
                        setShowYearPicker(false);
                      }}
                    >
                      <Text style={[styles.monthPickerText, isCurrentMonth && styles.monthPickerTextActive]}>
                        {format(month, 'MMM')}
                      </Text>
                      <Text style={[styles.monthPickerYear, isCurrentMonth && styles.monthPickerTextActive]}>
                        {format(month, 'yyyy')}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          )}

          {/* Calendar Grid */}
          <View style={styles.weekDaysHeader}>
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, i) => (
              <Text key={i} style={styles.weekDayLabel}>{day}</Text>
            ))}
          </View>

          <View style={styles.daysGrid}>
            {/* Add empty cells for days before the first of the month */}
            {Array.from({ length: startOfMonth(datePickerMonth).getDay() }).map((_, i) => (
              <View key={`empty-${i}`} style={styles.dayCell} />
            ))}
            {getDaysInMonth(datePickerMonth).map((date) => {
              const isSelected = isSameDay(date, goalDate);
              const isSelectable = isDateSelectable(date);
              const isTodayDate = isToday(date);
              return (
                <TouchableOpacity
                  key={date.toISOString()}
                  style={[
                    styles.dayCell,
                    isTodayDate && styles.dayCellToday,
                    isSelected && styles.dayCellSelected,
                    !isSelectable && styles.dayCellDisabled,
                  ]}
                  onPress={() => handleNativeDateSelect(date)}
                  disabled={!isSelectable}
                >
                  <Text
                    style={[
                      styles.dayCellText,
                      isTodayDate && styles.dayCellTextToday,
                      isSelected && styles.dayCellTextSelected,
                      !isSelectable && styles.dayCellTextDisabled,
                    ]}
                  >
                    {format(date, 'd')}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Action Buttons */}
          <View style={styles.datePickerActions}>
            <TouchableOpacity
              style={styles.datePickerCancelButton}
              onPress={() => setShowDatePicker(false)}
            >
              <Text style={styles.datePickerCancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.datePickerConfirmButton}
              onPress={() => setShowDatePicker(false)}
            >
              <Text style={styles.datePickerConfirmText}>Confirm</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderGoalStep = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>What's your goal?</Text>
      <Text style={styles.stepDescription}>
        Select your target race distance and tell us about your current fitness.
      </Text>

      <Text style={styles.inputLabel}>Preferred Units</Text>
      <View style={styles.unitsToggle}>
        <Pressable
          style={({ pressed }) => [
            styles.unitButton,
            units === 'km' && styles.unitButtonSelected,
            pressed && styles.unitButtonPressed,
          ]}
          onPress={() => {
            log.debug('KM button pressed');
            handleUnitSelect('km');
          }}
        >
          <Text style={[styles.unitButtonText, units === 'km' && styles.unitButtonTextSelected]}>
            Kilometers (km)
          </Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [
            styles.unitButton,
            units === 'mi' && styles.unitButtonSelected,
            pressed && styles.unitButtonPressed,
          ]}
          onPress={() => {
            log.debug('MI button pressed');
            handleUnitSelect('mi');
          }}
        >
          <Text style={[styles.unitButtonText, units === 'mi' && styles.unitButtonTextSelected]}>
            Miles (mi)
          </Text>
        </Pressable>
      </View>

      <Text style={styles.inputLabel}>Race Distance</Text>
      <View style={styles.optionsGrid}>
        {GOAL_DISTANCES.map((goal) => (
          <TouchableOpacity
            key={goal.id}
            style={[
              styles.optionCard,
              goalDistance === goal.id && styles.optionCardSelected,
            ]}
            onPress={() => {
              triggerHaptics();
              setGoalDistance(goal.id);
              // Set default target time if not already set
              if (!targetTime) {
                setTargetTime(goal.defaultTime);
              }
            }}
          >
            <Text style={[styles.optionLabel, goalDistance === goal.id && styles.optionLabelSelected]}>
              {goal.label}
            </Text>
            <Text style={styles.optionDescription}>{goal.description}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.inputLabel}>Target Race Date</Text>
      {Platform.OS === 'web' ? (
        <View style={styles.dateButtonContainer}>
          <View style={styles.dateButton}>
            <Ionicons name="calendar-outline" size={20} color={Colors.textSecondary} />
            <input
              ref={dateInputRef as any}
              type="date"
              value={format(goalDate, 'yyyy-MM-dd')}
              onChange={handleDateChange}
              min={format(new Date(), 'yyyy-MM-dd')}
              max={format(addMonths(new Date(), 24), 'yyyy-MM-dd')}
              style={{
                flex: 1,
                border: 'none',
                background: 'transparent',
                fontSize: 16,
                color: Colors.textPrimary,
                outline: 'none',
                cursor: 'pointer',
              }}
            />
          </View>
          <View style={styles.weeksUntilBadge}>
            <Text style={styles.weeksUntilText}>{weeksUntilRace} weeks</Text>
          </View>
        </View>
      ) : (
        <TouchableOpacity style={styles.dateButtonContainer} onPress={openDatePicker}>
          <View style={styles.dateButtonMain}>
            <View style={styles.dateButtonLeft}>
              <Ionicons name="calendar-outline" size={24} color={Colors.primary} />
            </View>
            <View style={styles.dateButtonContent}>
              <Text style={styles.dateButtonText}>{format(goalDate, 'EEEE, MMMM d, yyyy')}</Text>
              <Text style={styles.dateButtonSubtext}>{weeksUntilRace} weeks of training</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.textTertiary} />
          </View>
        </TouchableOpacity>
      )}

      <Text style={styles.inputLabel}>Current Weekly Mileage ({units})</Text>
      <TextInput
        style={styles.textInput}
        placeholder={units === 'km' ? 'e.g., 30' : 'e.g., 20'}
        placeholderTextColor={Colors.textTertiary}
        keyboardType="numeric"
        value={currentWeeklyDistance}
        onChangeText={setCurrentWeeklyDistance}
      />
    </View>
  );

  const renderExperienceStep = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>Tell us about yourself</Text>
      <Text style={styles.stepDescription}>
        This helps us tailor your plan to your experience level.
      </Text>

      <Text style={styles.inputLabel}>Experience Level</Text>
      <View style={styles.experienceOptions}>
        {EXPERIENCE_LEVELS.map((level) => (
          <TouchableOpacity
            key={level.id}
            style={[
              styles.experienceCard,
              experienceLevel === level.id && styles.experienceCardSelected,
            ]}
            onPress={() => {
              triggerHaptics();
              setExperienceLevel(level.id);
            }}
          >
            <Text style={[styles.experienceLabel, experienceLevel === level.id && styles.experienceLabelSelected]}>
              {level.label}
            </Text>
            <Text style={styles.experienceDescription}>{level.description}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.inputLabel}>Longest Run in Last 4 Weeks ({units})</Text>
      <TextInput
        style={styles.textInput}
        placeholder={units === 'km' ? 'e.g., 15' : 'e.g., 10'}
        placeholderTextColor={Colors.textTertiary}
        keyboardType="numeric"
        value={longestLongRunDistance}
        onChangeText={setLongestLongRunDistance}
      />

      <Text style={styles.inputLabel}>Any current injuries or niggles?</Text>
      <View style={styles.yesNoButtons}>
        <TouchableOpacity
          style={[styles.yesNoButton, !hasInjury && styles.yesNoButtonSelected]}
          onPress={() => setHasInjury(false)}
        >
          <Text style={[styles.yesNoText, !hasInjury && styles.yesNoTextSelected]}>No</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.yesNoButton, hasInjury && styles.yesNoButtonSelected]}
          onPress={() => setHasInjury(true)}
        >
          <Text style={[styles.yesNoText, hasInjury && styles.yesNoTextSelected]}>Yes</Text>
        </TouchableOpacity>
      </View>

      {hasInjury && (
        <TextInput
          style={[styles.textInput, styles.textArea]}
          placeholder="Describe your injury..."
          placeholderTextColor={Colors.textTertiary}
          multiline
          numberOfLines={3}
          value={injuryNotes}
          onChangeText={setInjuryNotes}
        />
      )}
    </View>
  );

  const renderScheduleStep = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>Plan your week</Text>
      <Text style={styles.stepDescription}>
        Set your preferred running frequency and workout days.
      </Text>

      <Text style={styles.inputLabel}>Running days per week (range)</Text>
      <Text style={styles.rangeHint}>
        Set a min-max range for flexibility. The AI will aim for the higher end when possible.
      </Text>

      <View style={styles.rangeContainer}>
        <View style={styles.rangeSection}>
          <Text style={styles.rangeSectionLabel}>Minimum</Text>
          <View style={styles.workoutCountButtons}>
            {[1, 2, 3, 4, 5, 6, 7].map((count) => (
              <TouchableOpacity
                key={count}
                style={[
                  styles.countButton,
                  minWorkoutsPerWeek === count && styles.countButtonSelected,
                  count > maxWorkoutsPerWeek && styles.countButtonDisabled,
                ]}
                onPress={() => {
                  if (count <= maxWorkoutsPerWeek) {
                    triggerHaptics();
                    setMinWorkoutsPerWeek(count);
                  }
                }}
                disabled={count > maxWorkoutsPerWeek}
              >
                <Text style={[
                  styles.countButtonText,
                  minWorkoutsPerWeek === count && styles.countButtonTextSelected,
                  count > maxWorkoutsPerWeek && styles.countButtonTextDisabled,
                ]}>
                  {count}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.rangeSection}>
          <Text style={styles.rangeSectionLabel}>Maximum</Text>
          <View style={styles.workoutCountButtons}>
            {[1, 2, 3, 4, 5, 6, 7].map((count) => (
              <TouchableOpacity
                key={count}
                style={[
                  styles.countButton,
                  maxWorkoutsPerWeek === count && styles.countButtonSelected,
                  count < minWorkoutsPerWeek && styles.countButtonDisabled,
                ]}
                onPress={() => {
                  if (count >= minWorkoutsPerWeek) {
                    triggerHaptics();
                    setMaxWorkoutsPerWeek(count);
                  }
                }}
                disabled={count < minWorkoutsPerWeek}
              >
                <Text style={[
                  styles.countButtonText,
                  maxWorkoutsPerWeek === count && styles.countButtonTextSelected,
                  count < minWorkoutsPerWeek && styles.countButtonTextDisabled,
                ]}>
                  {count}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>

      <View style={styles.rangeDisplay}>
        <Text style={styles.rangeDisplayText}>
          {minWorkoutsPerWeek === maxWorkoutsPerWeek
            ? `${minWorkoutsPerWeek} days per week`
            : `${minWorkoutsPerWeek}-${maxWorkoutsPerWeek} days per week`}
        </Text>
      </View>

      <Text style={styles.inputLabel}>Preferred workout days</Text>
      <View style={styles.daysRow}>
        {WORKOUT_DAYS.map((day) => (
          <TouchableOpacity
            key={day}
            style={[
              styles.dayButton,
              preferredDays.includes(day) && styles.dayButtonSelected,
            ]}
            onPress={() => toggleDay(day, preferredDays, setPreferredDays)}
          >
            <Text style={[styles.dayButtonText, preferredDays.includes(day) && styles.dayButtonTextSelected]}>
              {day}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.inputLabel}>Days you can't run (optional)</Text>
      <View style={styles.daysRow}>
        {WORKOUT_DAYS.map((day) => (
          <TouchableOpacity
            key={day}
            style={[
              styles.dayButton,
              unavailableDays.includes(day) && styles.dayButtonUnavailable,
            ]}
            onPress={() => toggleDay(day, unavailableDays, setUnavailableDays)}
          >
            <Text style={[styles.dayButtonText, unavailableDays.includes(day) && styles.dayButtonTextUnavailable]}>
              {day}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  const renderGoalsStep = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>Your Training Goals</Text>
      <Text style={styles.stepDescription}>
        Tell us more about what you want to achieve. This helps our AI create a more personalized plan.
      </Text>

      <Text style={styles.inputLabel}>What are your goals for this training cycle? (optional)</Text>
      <TextInput
        style={[styles.textInput, styles.textAreaLarge]}
        placeholder="Examples:
• I want to build my endurance base before focusing on speed
• I'm training for my first marathon and want to finish strong
• I want to improve my half marathon PR by 5 minutes
• I need a plan that works around my busy travel schedule
• I want to focus on consistency and injury prevention"
        placeholderTextColor={Colors.textTertiary}
        multiline
        numberOfLines={6}
        value={trainingGoals}
        onChangeText={setTrainingGoals}
        textAlignVertical="top"
      />

      <View style={styles.infoCard}>
        <Ionicons name="bulb-outline" size={20} color={Colors.warning} />
        <Text style={styles.infoText}>
          The more details you share, the better we can tailor your training plan. Include any constraints, preferences, or specific outcomes you're hoping for.
        </Text>
      </View>
    </View>
  );

  const renderPreferencesStep = () => {
    const selectedDistance = GOAL_DISTANCES.find(g => g.id === goalDistance);
    const calculatedPace = calculatePace(targetTime, goalDistance, units);

    return (
      <View style={styles.stepContent}>
        <Text style={styles.stepTitle}>Set Your Goal Time</Text>
        <Text style={styles.stepDescription}>
          What's your target finish time for the {selectedDistance?.label || 'race'}?
        </Text>

        <Text style={styles.inputLabel}>Target Finish Time</Text>
        <TextInput
          style={styles.textInput}
          placeholder={selectedDistance?.defaultTime || 'HH:MM:SS or MM:SS'}
          placeholderTextColor={Colors.textTertiary}
          value={targetTime}
          onChangeText={setTargetTime}
          keyboardType="numbers-and-punctuation"
        />

        {/* Pace Calculator Display */}
        {calculatedPace && goalDistance && (
          <View style={styles.paceCard}>
            <View style={styles.paceHeader}>
              <Ionicons name="speedometer" size={24} color={Colors.primary} />
              <Text style={styles.paceTitle}>Required Pace</Text>
            </View>
            <Text style={styles.paceValue}>
              {calculatedPace} per {units === 'mi' ? 'mile' : 'km'}
            </Text>
            <Text style={styles.paceDescription}>
              To finish {selectedDistance?.label} in {targetTime}
            </Text>
          </View>
        )}

        {!calculatedPace && targetTime && (
          <View style={styles.infoCard}>
            <Ionicons name="alert-circle-outline" size={20} color={Colors.warning} />
            <Text style={styles.infoText}>
              Enter time as MM:SS (e.g., 25:00) or HH:MM:SS (e.g., 3:45:00)
            </Text>
          </View>
        )}

        {!targetTime && (
          <View style={styles.infoCard}>
            <Ionicons name="information-circle-outline" size={20} color={Colors.info} />
            <Text style={styles.infoText}>
              If you don't have a specific time goal, we'll calculate target paces based on your current fitness.
            </Text>
          </View>
        )}
      </View>
    );
  };

  const renderReviewStep = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>Review your plan</Text>
      <Text style={styles.stepDescription}>
        Here's a summary of your training plan configuration.
      </Text>

      <View style={styles.reviewCard}>
        <View style={styles.reviewItem}>
          <Text style={styles.reviewLabel}>Goal</Text>
          <Text style={styles.reviewValue}>
            {GOAL_DISTANCES.find(g => g.id === goalDistance)?.label}
          </Text>
        </View>
        <View style={styles.reviewItem}>
          <Text style={styles.reviewLabel}>Race Date</Text>
          <Text style={styles.reviewValue}>{format(goalDate, 'MMMM d, yyyy')}</Text>
        </View>
        <View style={styles.reviewItem}>
          <Text style={styles.reviewLabel}>Current Mileage</Text>
          <Text style={styles.reviewValue}>{currentWeeklyDistance} {units}/week</Text>
        </View>
        <View style={styles.reviewItem}>
          <Text style={styles.reviewLabel}>Experience</Text>
          <Text style={styles.reviewValue}>
            {EXPERIENCE_LEVELS.find(e => e.id === experienceLevel)?.label}
          </Text>
        </View>
        <View style={styles.reviewItem}>
          <Text style={styles.reviewLabel}>Days/Week</Text>
          <Text style={styles.reviewValue}>
            {minWorkoutsPerWeek === maxWorkoutsPerWeek
              ? minWorkoutsPerWeek
              : `${minWorkoutsPerWeek}-${maxWorkoutsPerWeek}`}
          </Text>
        </View>
        <View style={styles.reviewItem}>
          <Text style={styles.reviewLabel}>Preferred Days</Text>
          <Text style={styles.reviewValue}>{preferredDays.join(', ')}</Text>
        </View>
        {trainingGoals.trim() && (
          <View style={[styles.reviewItem, styles.reviewItemColumn]}>
            <Text style={styles.reviewLabel}>Your Goals</Text>
            <Text style={styles.reviewValueSmall} numberOfLines={3}>
              {trainingGoals.trim()}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.infoCard}>
        <Ionicons name="sparkles" size={20} color={Colors.primary} />
        <Text style={styles.infoText}>
          Our AI will generate a personalized training plan based on your goals and preferences.
        </Text>
      </View>
    </View>
  );

  const renderStep = () => {
    switch (currentStep) {
      case 'goal':
        return renderGoalStep();
      case 'experience':
        return renderExperienceStep();
      case 'schedule':
        return renderScheduleStep();
      case 'goals':
        return renderGoalsStep();
      case 'preferences':
        return renderPreferencesStep();
      case 'review':
        return renderReviewStep();
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
          <Ionicons name="close" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.progressContainer}>
          {steps.map((step, index) => (
            <View
              key={step}
              style={[
                styles.progressDot,
                index <= currentStepIndex && styles.progressDotActive,
              ]}
            />
          ))}
        </View>
        <View style={styles.placeholder} />
      </View>

      {/* Content */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {renderStep()}
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        {currentStepIndex > 0 && (
          <TouchableOpacity style={styles.backButton} onPress={handleBack}>
            <Ionicons name="arrow-back" size={20} color={Colors.textSecondary} />
            <Text style={styles.backButtonText}>Back</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[
            styles.nextButton,
            !canProceed() && styles.nextButtonDisabled,
            currentStepIndex === 0 && styles.nextButtonFull,
          ]}
          onPress={currentStep === 'review' ? handleSubmit : handleNext}
          disabled={!canProceed()}
        >
          <Text style={styles.nextButtonText}>
            {currentStep === 'review' ? 'Create Plan' : 'Continue'}
          </Text>
          {currentStep !== 'review' && (
            <Ionicons name="arrow-forward" size={20} color={Colors.textInverse} />
          )}
        </TouchableOpacity>
      </View>

      {/* Date Picker Modal for Native */}
      {renderDatePickerModal()}

      {/* Unit Change Confirmation Modal */}
      <Modal
        visible={showUnitConfirm}
        transparent
        animationType="fade"
        onRequestClose={cancelUnitChange}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.unitConfirmModal}>
            <View style={styles.unitConfirmHeader}>
              <Ionicons name="swap-horizontal" size={32} color={Colors.primary} />
              <Text style={styles.unitConfirmTitle}>Change Units?</Text>
            </View>
            <Text style={styles.unitConfirmMessage}>
              Are you sure you want to change your preferred units to{' '}
              <Text style={styles.unitConfirmHighlight}>
                {pendingUnit === 'km' ? 'Kilometers (km)' : 'Miles (mi)'}
              </Text>
              ?
            </Text>
            <Text style={styles.unitConfirmNote}>
              This will affect how distances are displayed throughout the app.
            </Text>
            <View style={styles.unitConfirmActions}>
              <TouchableOpacity
                style={styles.unitConfirmCancelButton}
                onPress={cancelUnitChange}
              >
                <Text style={styles.unitConfirmCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.unitConfirmSaveButton}
                onPress={confirmUnitChange}
              >
                <Text style={styles.unitConfirmSaveText}>Save</Text>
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
  placeholder: {
    width: 32,
  },
  progressContainer: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.border,
  },
  progressDotActive: {
    backgroundColor: Colors.primary,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  stepContent: {
    flex: 1,
  },
  stepTitle: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  stepDescription: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    lineHeight: 22,
    marginBottom: Spacing.xl,
  },
  inputLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
    marginTop: Spacing.lg,
  },
  textInput: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  textAreaLarge: {
    minHeight: 150,
    textAlignVertical: 'top',
    paddingTop: Spacing.md,
  },
  optionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  optionCard: {
    width: '48%',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 2,
    borderColor: Colors.border,
  },
  optionCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '10',
  },
  optionLabel: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  optionLabelSelected: {
    color: Colors.primary,
  },
  optionDescription: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  dateButtonContainer: {
    gap: Spacing.sm,
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  dateButtonMain: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 2,
    borderColor: Colors.border,
  },
  dateButtonLeft: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  dateButtonContent: {
    flex: 1,
  },
  dateButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  dateButtonSubtext: {
    fontSize: FontSize.sm,
    color: Colors.primary,
    marginTop: 2,
  },
  weeksUntilBadge: {
    backgroundColor: Colors.primary + '15',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    alignSelf: 'flex-start',
  },
  weeksUntilText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.primary,
  },
  experienceOptions: {
    gap: Spacing.sm,
  },
  experienceCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 2,
    borderColor: Colors.border,
  },
  experienceCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '10',
  },
  experienceLabel: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  experienceLabelSelected: {
    color: Colors.primary,
  },
  experienceDescription: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  unitsToggle: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  unitButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.border,
  },
  unitButtonSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '10',
  },
  unitButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  unitButtonTextSelected: {
    color: Colors.primary,
  },
  unitButtonPressed: {
    opacity: 0.7,
    transform: [{ scale: 0.98 }],
  },
  yesNoButtons: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  yesNoButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.border,
  },
  yesNoButtonSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '10',
  },
  yesNoText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  yesNoTextSelected: {
    color: Colors.primary,
  },
  rangeContainer: {
    gap: Spacing.md,
  },
  rangeSection: {
    gap: Spacing.xs,
  },
  rangeSectionLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.medium,
    color: Colors.textTertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  rangeHint: {
    fontSize: FontSize.sm,
    color: Colors.textTertiary,
    marginBottom: Spacing.md,
    marginTop: -Spacing.xs,
  },
  rangeDisplay: {
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    marginTop: Spacing.sm,
  },
  rangeDisplayText: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.primary,
  },
  workoutCountButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  countButton: {
    width: 40,
    height: 40,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.border,
  },
  countButtonSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '10',
  },
  countButtonDisabled: {
    opacity: 0.3,
  },
  countButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
  },
  countButtonTextSelected: {
    color: Colors.primary,
  },
  countButtonTextDisabled: {
    color: Colors.textTertiary,
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.border,
  },
  dayButtonSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  dayButtonUnavailable: {
    borderColor: Colors.error,
    backgroundColor: Colors.error + '20',
  },
  dayButtonText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
  },
  dayButtonTextSelected: {
    color: Colors.textInverse,
  },
  dayButtonTextUnavailable: {
    color: Colors.error,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    backgroundColor: Colors.info + '10',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginTop: Spacing.lg,
  },
  paceCard: {
    backgroundColor: Colors.primary + '10',
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginTop: Spacing.lg,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.primary + '30',
  },
  paceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  paceTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.primary,
  },
  paceValue: {
    fontSize: FontSize.xxxl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  paceDescription: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  infoText: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  reviewCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  reviewItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  reviewItemColumn: {
    flexDirection: 'column',
    gap: Spacing.xs,
  },
  reviewLabel: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
  },
  reviewValue: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textPrimary,
  },
  reviewValueSmall: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    lineHeight: 18,
  },
  footer: {
    flexDirection: 'row',
    padding: Spacing.md,
    paddingBottom: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: Spacing.sm,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    gap: Spacing.xs,
  },
  backButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  nextButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.md,
    gap: Spacing.sm,
  },
  nextButtonFull: {
    flex: 1,
  },
  nextButtonDisabled: {
    backgroundColor: Colors.primaryLight,
    opacity: 0.5,
  },
  nextButtonText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textInverse,
  },
  // Date Picker Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
  },
  datePickerModal: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    width: '100%',
    maxWidth: 380,
    maxHeight: '90%',
  },
  datePickerSummary: {
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    marginBottom: Spacing.md,
  },
  datePickerSummaryDate: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  datePickerSummaryWeeks: {
    fontSize: FontSize.sm,
    color: Colors.primary,
    marginTop: Spacing.xs,
    fontWeight: FontWeight.medium,
  },
  presetsContainer: {
    marginBottom: Spacing.md,
  },
  presetsLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Colors.textTertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.sm,
    paddingHorizontal: Spacing.xs,
  },
  presetsScroll: {
    marginHorizontal: -Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingRight: Spacing.md,
  },
  presetButton: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.border,
    minWidth: 80,
  },
  presetButtonActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '15',
  },
  presetButtonText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  presetButtonTextActive: {
    color: Colors.primary,
  },
  presetButtonDate: {
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  presetButtonDateActive: {
    color: Colors.primary,
  },
  datePickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.xs,
  },
  monthNavButton: {
    padding: Spacing.sm,
  },
  monthYearButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  datePickerTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  monthPickerScroll: {
    marginBottom: Spacing.md,
    marginHorizontal: -Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  monthPickerRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingRight: Spacing.md,
  },
  monthPickerButton: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    minWidth: 60,
  },
  monthPickerButtonActive: {
    backgroundColor: Colors.primary,
  },
  monthPickerText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.textPrimary,
  },
  monthPickerYear: {
    fontSize: FontSize.xs,
    color: Colors.textTertiary,
  },
  monthPickerTextActive: {
    color: Colors.textInverse,
  },
  weekDaysHeader: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: Spacing.sm,
    paddingHorizontal: Spacing.xs,
  },
  weekDayLabel: {
    width: 40,
    textAlign: 'center',
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.textTertiary,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: Spacing.xs,
  },
  dayCell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayCellToday: {
    borderWidth: 2,
    borderColor: Colors.primary,
    borderRadius: 20,
  },
  dayCellSelected: {
    backgroundColor: Colors.primary,
    borderRadius: 20,
  },
  dayCellDisabled: {
    opacity: 0.3,
  },
  dayCellText: {
    fontSize: FontSize.md,
    color: Colors.textPrimary,
  },
  dayCellTextToday: {
    color: Colors.primary,
    fontWeight: FontWeight.semibold,
  },
  dayCellTextSelected: {
    color: Colors.textInverse,
    fontWeight: FontWeight.semibold,
  },
  dayCellTextDisabled: {
    color: Colors.textTertiary,
  },
  datePickerActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  datePickerCancelButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
  },
  datePickerCancelText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  datePickerConfirmButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.md,
  },
  datePickerConfirmText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textInverse,
  },
  // Unit Confirmation Modal Styles
  unitConfirmModal: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    width: '90%',
    maxWidth: 340,
  },
  unitConfirmHeader: {
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  unitConfirmTitle: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginTop: Spacing.sm,
  },
  unitConfirmMessage: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  unitConfirmHighlight: {
    fontWeight: FontWeight.semibold,
    color: Colors.primary,
  },
  unitConfirmNote: {
    fontSize: FontSize.sm,
    color: Colors.textTertiary,
    textAlign: 'center',
    marginTop: Spacing.sm,
    fontStyle: 'italic',
  },
  unitConfirmActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xl,
  },
  unitConfirmCancelButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
  },
  unitConfirmCancelText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  unitConfirmSaveButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.md,
  },
  unitConfirmSaveText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textInverse,
  },
});
