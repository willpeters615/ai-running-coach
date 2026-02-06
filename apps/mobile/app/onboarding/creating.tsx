import React, { useEffect, useState, useCallback } from 'react';
import { Alert } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { PlanCreatingScreen } from '../../src/components/PlanCreatingScreen';
import { api } from '../../src/lib/api';
import { usePlanStore } from '../../src/stores/planStore';
import { differenceInWeeks } from 'date-fns';

export default function CreatingPlanScreen() {
  const params = useLocalSearchParams();
  const { fetchPlans } = usePlanStore();
  const [hasStarted, setHasStarted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [estimatedSeconds, setEstimatedSeconds] = useState(15);
  const [isComplete, setIsComplete] = useState(false);
  const [startTime] = useState(Date.now());

  // Calculate estimated time based on plan complexity
  const calculateEstimatedTime = useCallback((questionnaire: any) => {
    const goalDate = new Date(questionnaire.goalDate);
    const weeks = differenceInWeeks(goalDate, new Date());

    // Base time: 10 seconds
    // Add ~0.5 seconds per week of plan
    // Longer plans have more days to generate
    const baseSeconds = 10;
    const perWeekSeconds = 0.5;
    const estimated = Math.max(10, Math.min(45, baseSeconds + (weeks * perWeekSeconds)));

    return Math.round(estimated);
  }, []);

  // Update progress based on elapsed time
  useEffect(() => {
    if (isComplete) return;

    const interval = setInterval(() => {
      const elapsed = (Date.now() - startTime) / 1000;
      // Progress follows a curve that slows down as it approaches 90%
      // This way it never quite reaches 100% until the API actually completes
      const rawProgress = elapsed / estimatedSeconds;
      const curvedProgress = Math.min(0.9, 1 - Math.exp(-2 * rawProgress));
      setProgress(curvedProgress);
    }, 100);

    return () => clearInterval(interval);
  }, [startTime, estimatedSeconds, isComplete]);

  useEffect(() => {
    if (hasStarted) return;
    setHasStarted(true);

    const createPlan = async () => {
      try {
        // Parse the questionnaire data from params
        const questionnaire = JSON.parse(params.questionnaire as string);

        // Calculate and set estimated time
        const estimated = calculateEstimatedTime(questionnaire);
        setEstimatedSeconds(estimated);

        // Create the plan
        await api.createPlan(questionnaire);

        // Mark as complete - this triggers the progress to jump to 100%
        setIsComplete(true);
        setProgress(1);

        // Fetch updated plans
        await fetchPlans();

        // Brief delay to show completion state
        await new Promise(resolve => setTimeout(resolve, 500));

        // Navigate to tabs
        router.replace('/(tabs)');
      } catch (error) {
        console.error('Failed to create plan:', error);
        Alert.alert(
          'Error',
          'Failed to create your training plan. Please try again.',
          [
            {
              text: 'Try Again',
              onPress: () => router.back(),
            },
          ]
        );
      }
    };

    createPlan();
  }, [hasStarted, params.questionnaire, fetchPlans, calculateEstimatedTime]);

  return (
    <PlanCreatingScreen
      progress={progress}
      estimatedSeconds={estimatedSeconds}
      isComplete={isComplete}
    />
  );
}
