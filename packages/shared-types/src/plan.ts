import { ExperienceLevel } from './user';
import { PlanDay } from './workout';

export type GoalDistance = '5k' | '10k' | 'half' | 'marathon' | 'ultra';
export type PlanStatus = 'active' | 'completed' | 'archived';
export type Phase = 'base' | 'build1' | 'build2' | 'peak' | 'taper' | 'race';

export interface Plan {
  id: string;
  userId: string;
  name: string | null;
  goalDistance: GoalDistance;
  goalDate: string; // ISO date
  goalTimeSeconds: number | null;
  startingWeeklyKm: number;
  targetWeeklyKm: number;
  experienceLevel: ExperienceLevel;
  workoutsPerWeek: number;
  questionnaireData: QuestionnaireData;
  status: PlanStatus;
  autoAdaptEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PlanWeek {
  id: string;
  planId: string;
  weekNumber: number;
  startDate: string;
  endDate: string;
  phase: Phase;
  isCutback: boolean;
  targetVolumeKm: number;
  actualVolumeKm: number | null;
  intensityFocus: string | null;
  notes: string | null;
  createdAt: string;
}

export interface PlanWithDetails extends Plan {
  weeks: PlanWeek[];
  days: PlanDay[];
}

export interface QuestionnaireData {
  goalDistance: GoalDistance;
  goalDate: string;
  goalTimeSeconds: number | null;
  currentWeeklyKm: number;
  longestLongRunKm: number;
  experienceLevel: ExperienceLevel;
  workoutsPerWeek: number;
  workoutsPerWeekRange?: { min: number; max: number };
  preferredWorkoutDays: number[];
  unavailableDays: number[];
  injuryHistory: InjuryHistory;
  trainingGoals?: string;
  intensityTracking: IntensityTracking;
  terrainAccess: string[];
  crossTrainingAvailable: string[];
  deviceBrands: DeviceBrand[];
  units: 'km' | 'mi';
  timezone: string;
}

export interface InjuryHistory {
  hasInjuries: boolean;
  currentNiggles: boolean;
  injuryTypes?: string[];
  notes?: string;
}

export type IntensityTracking = 'pace' | 'hr' | 'rpe';
export type DeviceBrand = 'garmin' | 'coros' | 'apple' | 'none';

export interface CreatePlanRequest {
  questionnaire: QuestionnaireData;
}

export interface CreatePlanResponse {
  plan: Plan;
  weeks: PlanWeek[];
  days: PlanDay[];
}
