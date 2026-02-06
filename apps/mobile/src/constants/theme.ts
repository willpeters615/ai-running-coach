// Design tokens for the AI Running Coach app

export const Colors = {
  // Primary palette
  primary: '#4F46E5', // Indigo - main brand color
  primaryLight: '#818CF8',
  primaryDark: '#3730A3',

  // Workout type colors
  easy: '#10B981', // Emerald
  workout: '#F59E0B', // Amber
  longRun: '#8B5CF6', // Violet
  rest: '#6B7280', // Gray
  crossTrain: '#06B6D4', // Cyan

  // Status colors
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#3B82F6',

  // Neutrals
  background: '#FFFFFF',
  backgroundSecondary: '#F9FAFB',
  surface: '#FFFFFF',
  surfaceSecondary: '#F3F4F6',
  border: '#E5E7EB',
  borderLight: '#F3F4F6',

  // Text
  textPrimary: '#111827',
  textSecondary: '#6B7280',
  textTertiary: '#9CA3AF',
  textInverse: '#FFFFFF',

  // Dark mode variants
  dark: {
    background: '#111827',
    backgroundSecondary: '#1F2937',
    surface: '#1F2937',
    surfaceSecondary: '#374151',
    border: '#374151',
    borderLight: '#4B5563',
    textPrimary: '#F9FAFB',
    textSecondary: '#9CA3AF',
    textTertiary: '#6B7280',
  },
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const BorderRadius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  full: 9999,
};

export const FontSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const FontWeight = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
};

// Workout type display configuration
export const WorkoutTypeConfig = {
  easy: {
    label: 'Easy Run',
    color: Colors.easy,
    icon: 'walk-outline',
  },
  workout: {
    label: 'Workout',
    color: Colors.workout,
    icon: 'flame-outline',
  },
  long_run: {
    label: 'Long Run',
    color: Colors.longRun,
    icon: 'trail-sign-outline',
  },
  rest: {
    label: 'Rest',
    color: Colors.rest,
    icon: 'bed-outline',
  },
  cross_train: {
    label: 'Cross Train',
    color: Colors.crossTrain,
    icon: 'bicycle-outline',
  },
} as const;
