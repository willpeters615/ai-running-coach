import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, FontSize, FontWeight } from '../constants';

const PIXEL_SIZE = 4;

// Running animation frames - pixel art runner
const RUNNER_FRAMES = [
  // Frame 1 - Right leg forward
  [
    '      ████      ',
    '    ████████    ',
    '    ██░░░░██    ',
    '    ░░████░░    ',
    '      ████      ',
    '    ████████    ',
    '  ██████████    ',
    '  ██░░████░░██  ',
    '    ░░████░░    ',
    '      ████      ',
    '    ██░░░░      ',
    '    ██    ██    ',
    '  ████      ██  ',
    '  ██          ██',
  ],
  // Frame 2 - Legs together (mid-stride)
  [
    '      ████      ',
    '    ████████    ',
    '    ██░░░░██    ',
    '    ░░████░░    ',
    '      ████      ',
    '    ████████    ',
    '  ██████████    ',
    '  ██░░████░░██  ',
    '    ░░████░░    ',
    '      ████      ',
    '      ████      ',
    '      ████      ',
    '      ████      ',
    '    ██    ██    ',
  ],
  // Frame 3 - Left leg forward
  [
    '      ████      ',
    '    ████████    ',
    '    ██░░░░██    ',
    '    ░░████░░    ',
    '      ████      ',
    '    ████████    ',
    '    ██████████  ',
    '  ██░░████░░██  ',
    '    ░░████░░    ',
    '      ████      ',
    '      ░░░░██    ',
    '    ██    ██    ',
    '  ██      ████  ',
    '██          ██  ',
  ],
  // Frame 4 - Legs together (mid-stride)
  [
    '      ████      ',
    '    ████████    ',
    '    ██░░░░██    ',
    '    ░░████░░    ',
    '      ████      ',
    '    ████████    ',
    '  ██████████    ',
    '  ██░░████░░██  ',
    '    ░░████░░    ',
    '      ████      ',
    '      ████      ',
    '      ████      ',
    '      ████      ',
    '    ██    ██    ',
  ],
];

// Messages that progress with the plan creation
const MESSAGES = [
  { threshold: 0, text: 'Analyzing your running profile...' },
  { threshold: 0.15, text: 'Calculating optimal training zones...' },
  { threshold: 0.30, text: 'Building your weekly schedule...' },
  { threshold: 0.45, text: 'Designing quality workouts...' },
  { threshold: 0.60, text: 'Adding recovery days...' },
  { threshold: 0.75, text: 'Optimizing workout progression...' },
  { threshold: 0.90, text: 'Finalizing your plan...' },
  { threshold: 1.0, text: 'Plan ready!' },
];

interface PlanCreatingScreenProps {
  progress?: number;
  estimatedSeconds?: number;
  isComplete?: boolean;
}

export function PlanCreatingScreen({
  progress = 0,
  estimatedSeconds = 15,
  isComplete = false,
}: PlanCreatingScreenProps) {
  const [frameIndex, setFrameIndex] = useState(0);
  const [dots, setDots] = useState('');

  useEffect(() => {
    // Frame animation - cycle through running frames
    const frameInterval = setInterval(() => {
      setFrameIndex(prev => (prev + 1) % RUNNER_FRAMES.length);
    }, 150); // Fast animation for running effect

    // Dots animation
    const dotsInterval = setInterval(() => {
      setDots(prev => prev.length >= 3 ? '' : prev + '.');
    }, 400);

    return () => {
      clearInterval(frameInterval);
      clearInterval(dotsInterval);
    };
  }, []);

  // Get current message based on progress
  const currentMessage = MESSAGES.reduce((acc, msg) => {
    if (progress >= msg.threshold) return msg.text;
    return acc;
  }, MESSAGES[0].text);

  // Calculate remaining time estimate
  const getTimeRemaining = () => {
    if (isComplete) return 'Complete!';

    const remaining = Math.max(0, estimatedSeconds * (1 - progress));
    if (remaining < 1) return 'Almost done...';
    if (remaining < 5) return 'Just a few more seconds...';
    if (remaining < 10) return `About ${Math.ceil(remaining)} seconds remaining`;
    return `About ${Math.ceil(remaining / 5) * 5} seconds remaining`;
  };

  const renderPixelArt = () => {
    const currentFrame = RUNNER_FRAMES[frameIndex];
    return (
      <View style={styles.pixelContainer}>
        {currentFrame.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.pixelRow}>
            {row.split('').map((pixel, colIndex) => {
              let color = 'transparent';
              if (pixel === '█') color = Colors.textPrimary;
              else if (pixel === '░') color = Colors.primary;

              return (
                <View
                  key={colIndex}
                  style={[
                    styles.pixel,
                    { backgroundColor: color },
                  ]}
                />
              );
            })}
          </View>
        ))}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.animationContainer}>
          {renderPixelArt()}
        </View>

        <Text style={styles.title}>
          {isComplete ? 'Plan Created!' : 'Creating Your Plan'}
        </Text>
        <Text style={styles.message}>
          {isComplete ? 'Your personalized training plan is ready' : `${currentMessage}${dots}`}
        </Text>

        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.round(progress * 100)}%`,
                  backgroundColor: isComplete ? Colors.success : Colors.primary,
                }
              ]}
            />
          </View>
          <Text style={styles.progressText}>
            {Math.round(progress * 100)}%
          </Text>
        </View>

        <Text style={styles.timeRemaining}>
          {getTimeRemaining()}
        </Text>

        <Text style={styles.hint}>
          {isComplete
            ? 'Redirecting to your dashboard...'
            : 'Our AI coach is crafting a personalized training plan just for you'}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  animationContainer: {
    marginBottom: Spacing.xl,
    padding: Spacing.lg,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Colors.border,
  },
  pixelContainer: {
    flexDirection: 'column',
  },
  pixelRow: {
    flexDirection: 'row',
  },
  pixel: {
    width: PIXEL_SIZE,
    height: PIXEL_SIZE,
  },
  title: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
    textAlign: 'center',
  },
  message: {
    fontSize: FontSize.md,
    color: Colors.primary,
    marginBottom: Spacing.lg,
    textAlign: 'center',
    minHeight: 24,
  },
  progressContainer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.sm,
  },
  progressBar: {
    flex: 1,
    height: 8,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  progressText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
    minWidth: 40,
    textAlign: 'right',
  },
  timeRemaining: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.lg,
  },
  hint: {
    fontSize: FontSize.sm,
    color: Colors.textTertiary,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
});
