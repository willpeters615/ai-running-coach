import { ExperienceLevel, GoalDistance } from '@ai-running-coach/shared-types';

// Maximum weekly volume ramp rates by experience level
export const RAMP_RATES: Record<ExperienceLevel, number> = {
  beginner: 0.05,      // 5% max per week
  intermediate: 0.08,  // 8% max per week
  advanced: 0.10,      // 10% max per week
};

// Maximum long run as percentage of weekly volume
export const LONG_RUN_MAX_PERCENT: Record<ExperienceLevel, number> = {
  beginner: 0.25,      // 25% of weekly volume
  intermediate: 0.30,  // 30% of weekly volume
  advanced: 0.35,      // 35% of weekly volume
};

// Cutback week configuration
export const CUTBACK_FREQUENCY = 4; // Every 4th week
export const CUTBACK_REDUCTION = 0.20; // 20% reduction

// Taper weeks by goal distance
export const TAPER_WEEKS: Record<GoalDistance, number> = {
  '5k': 1,
  '10k': 1,
  'half': 2,
  'marathon': 3,
  'ultra': 3,
};

// Maximum volume caps by goal distance and experience
export const MAX_WEEKLY_VOLUME: Record<GoalDistance, Record<ExperienceLevel, number>> = {
  '5k': { beginner: 40, intermediate: 60, advanced: 80 },
  '10k': { beginner: 50, intermediate: 70, advanced: 100 },
  'half': { beginner: 55, intermediate: 80, advanced: 120 },
  'marathon': { beginner: 65, intermediate: 100, advanced: 150 },
  'ultra': { beginner: 80, intermediate: 120, advanced: 180 },
};

// Minimum volume to start a plan
export const MIN_STARTING_VOLUME: Record<GoalDistance, number> = {
  '5k': 10,
  '10k': 15,
  'half': 20,
  'marathon': 25,
  'ultra': 40,
};

// Phase distribution by plan length
export const PHASE_DISTRIBUTION = {
  short: [0.30, 0.30, 0.25, 0.15],   // 8-10 weeks: [base, build1, build2, peak]
  medium: [0.25, 0.25, 0.25, 0.25],  // 12-16 weeks
  long: [0.20, 0.25, 0.30, 0.25],    // 18+ weeks
} as const;

// Intensity distribution (polarized model)
export const INTENSITY_DISTRIBUTION = {
  easy: 0.80,    // 80% of volume at Z1/Z2
  moderate: 0.10, // 10% at Z3
  hard: 0.10,    // 10% at Z4/Z5
} as const;

// Heart rate zones (% of max HR)
export const HR_ZONES = {
  Z1: { min: 0.50, max: 0.60, name: 'Recovery' },
  Z2: { min: 0.60, max: 0.70, name: 'Easy Aerobic' },
  Z3: { min: 0.70, max: 0.80, name: 'Aerobic' },
  Z4: { min: 0.80, max: 0.90, name: 'Threshold' },
  Z5: { min: 0.90, max: 1.00, name: 'VO2max' },
} as const;

// Training load thresholds (ACWR)
export const ACWR_THRESHOLDS = {
  low: 0.8,        // Below this = undertrained
  optimal_low: 0.8,
  optimal_high: 1.3,
  high: 1.5,       // Above this = injury risk
} as const;

// Days between hard workouts
export const MIN_RECOVERY_DAYS = {
  beginner: 2,
  intermediate: 1,
  advanced: 1,
} as const;

// Workout type weights for training load calculation
export const WORKOUT_LOAD_MULTIPLIERS = {
  rest: 0,
  easy: 1.0,
  cross_train: 0.7,
  long_run: 1.3,
  workout: 1.5,  // Tempo, threshold, intervals
  race: 2.0,
} as const;
