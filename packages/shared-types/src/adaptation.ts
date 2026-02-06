export type AdaptationTrigger = 'auto' | 'user_request' | 'safety';
export type AdaptationStatus = 'pending' | 'approved' | 'rejected' | 'applied';
export type AdaptationOperation = 'swap' | 'reduce_volume' | 'increase_volume' | 'insert_rest' | 'remove_workout' | 'modify_intensity';

export interface Adaptation {
  id: string;
  planId: string;
  triggeredBy: AdaptationTrigger;
  weekStart: string | null;
  inputData: AdaptationInput;
  actions: AdaptationAction[];
  rationale: string;
  status: AdaptationStatus;
  approvedAt: string | null;
  createdAt: string;
}

export interface AdaptationInput {
  athlete: {
    experienceLevel: string;
    baselineWeeklyKm: number;
  };
  weekSummary: {
    plannedKm: number;
    completedKm: number;
    workoutOutcomes: WorkoutOutcome[];
    checkIns: {
      avgSleep: SleepQuality;
      avgSoreness: number;
      avgEnergy: number;
    };
  };
  recentTrends: {
    volumeTrend: 'increasing' | 'stable' | 'decreasing';
    fatigueScore: number; // 0-100
    complianceRate: number; // 0-1
  };
  upcomingWeek: any[]; // Current plan for next week
}

export interface WorkoutOutcome {
  date: string;
  plannedType: string;
  completedType: string | null;
  plannedDistanceKm: number;
  completedDistanceKm: number | null;
  rpe: number | null;
  hrDrift: number | null; // % increase in HR at same pace
}

export interface AdaptationAction {
  operation: AdaptationOperation;
  date?: string;
  from?: string;
  to?: string;
  percent?: number;
  reason?: string;
}

export interface AdaptationResponse {
  actions: AdaptationAction[];
  rationale: string;
  confidenceScore: number; // 0-1
}

export interface RequestAdaptationRequest {
  reason?: string; // User-provided reason if manual request
  forceRecalculate?: boolean;
}

export interface ApproveAdaptationRequest {
  approved: boolean;
  modifications?: AdaptationAction[]; // User can modify before approving
}

// Helper to calculate fatigue score
export function calculateFatigueScore(
  avgSoreness: number,
  avgEnergy: number,
  avgSleep: string,
  complianceRate: number
): number {
  const sleepScores: Record<string, number> = {
    excellent: 0,
    good: 15,
    fair: 35,
    poor: 60,
  };

  const sorenessScore = (avgSoreness - 1) * 15; // 0-60
  const energyScore = (5 - avgEnergy) * 10; // 0-40
  const sleepScore = sleepScores[avgSleep] || 30;
  const overtrainingRisk = complianceRate > 1.1 ? 20 : 0; // Doing more than planned

  return Math.min(100, sorenessScore + energyScore + sleepScore + overtrainingRisk);
}

import { SleepQuality } from './checkin';
