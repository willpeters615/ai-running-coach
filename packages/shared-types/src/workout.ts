export type WorkoutType = 'easy' | 'workout' | 'long_run' | 'rest' | 'cross_train' | 'race';
export type DayStatus = 'scheduled' | 'completed' | 'skipped' | 'modified';
export type TargetMetric = 'pace' | 'hr' | 'rpe';

export interface PlanDay {
  id: string;
  planId: string;
  weekId: string;
  date: string;
  dayOfWeek: number; // 0-6
  workoutType: WorkoutType;
  title: string;
  description: string | null;
  purpose: string | null;
  targetDistanceKm: number | null;
  targetDurationMin: number | null;
  warmupMin: number | null;
  cooldownMin: number | null;
  targetMetric: TargetMetric | null;
  targetZones: TargetZone[] | null;
  structuredSteps: WorkoutStep[] | null;
  exportStatus: ExportStatus;
  status: DayStatus;
  completedActivityId: string | null;
  actualDistanceKm?: number | null;
  actualDurationMin?: number | null;
  completedAt?: string | null;
  rpe?: number | null;
  notes: string | null;
  safetyWarnings: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TargetZone {
  name: string; // e.g., "Z2", "Tempo", "Threshold"
  from: number;
  to: number;
  unit: 'min/km' | 'min/mi' | 'bpm' | 'rpe';
}

export interface WorkoutStep {
  type: 'warmup' | 'interval' | 'recovery' | 'cooldown' | 'steady';
  durationMin?: number;
  distanceKm?: number;
  reps?: number;
  workMin?: number;
  workIntensity?: string;
  recoverMin?: number;
  recoverIntensity?: string;
  intensity?: string;
  notes?: string;
}

export interface ExportStatus {
  garmin?: ExportState;
  coros?: ExportState;
  apple?: ExportState;
}

export interface ExportState {
  exported: boolean;
  exportedAt?: string;
  externalId?: string;
  error?: string;
}

// For drag-and-drop rescheduling
export interface MoveDayRequest {
  fromDate: string;
  toDate: string;
}

export interface UpdateDayRequest {
  title?: string;
  description?: string;
  targetDistanceKm?: number;
  targetDurationMin?: number;
  actualDistanceKm?: number;
  actualDurationMin?: number;
  completedAt?: string;
  rpe?: number;
  notes?: string;
  status?: DayStatus;
}

// Workout colors for calendar UI
export const WORKOUT_COLORS: Record<WorkoutType, string> = {
  easy: '#4CAF50',      // Green
  workout: '#FF9800',   // Orange
  long_run: '#2196F3',  // Blue
  rest: '#9E9E9E',      // Gray
  cross_train: '#9C27B0', // Purple
  race: '#F44336',      // Red
};

export const WORKOUT_LABELS: Record<WorkoutType, string> = {
  easy: 'Easy',
  workout: 'Workout',
  long_run: 'Long Run',
  rest: 'Rest',
  cross_train: 'Cross Train',
  race: 'Race',
};
