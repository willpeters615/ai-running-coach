import {
  ExperienceLevel,
  QuestionnaireData,
  PlanWeek,
  PlanDay,
  WorkoutType,
} from '@ai-running-coach/shared-types';
import {
  RAMP_RATES,
  LONG_RUN_MAX_PERCENT,
  MIN_RECOVERY_DAYS,
} from './constants';
import { round } from './utils';

export interface ValidationContext {
  questionnaire: QuestionnaireData;
  mesocycle: {
    weeks: PlanWeek[];
  };
}

export interface SafetyViolation {
  type: string;
  message: string;
  severity: 'warning' | 'error';
  dayIndex?: number;
  weekIndex?: number;
}

export interface SafetyCheckResult {
  violations: SafetyViolation[];
  canAutoCorrect: boolean;
  corrections: Record<number, Partial<PlanDay>>;
}

export interface NormalizedDay {
  id: string;
  planId: string;
  weekId: string;
  date: string;
  dayOfWeek: number;
  workoutType: WorkoutType;
  title: string;
  description: string | null;
  purpose: string | null;
  targetDistanceKm: number | null;
  targetDurationMin: number | null;
  warmupMin: number | null;
  cooldownMin: number | null;
  targetMetric: 'pace' | 'hr' | 'rpe' | null;
  targetZones: any[] | null;
  structuredSteps: any[] | null;
  exportStatus: Record<string, any>;
  status: 'scheduled';
  completedActivityId: null;
  notes: string | null;
  safetyWarnings: string[];
}

export class RulesEngine {
  private roundDown(value: number, decimals: number = 1): number {
    const factor = Math.pow(10, decimals);
    return Math.floor(value * factor) / factor;
  }

  /**
   * Validate and correct a generated plan to ensure safety
   */
  validateAndCorrect(days: any[], context: ValidationContext): NormalizedDay[] {
    const validated: NormalizedDay[] = [];
    const weeks = this.groupByWeek(days);
    let previousWeekVolume = context.questionnaire.currentWeeklyKm;

    weeks.forEach((weekDays, weekIndex) => {
      const weekNumber = weekIndex + 1;
      const isCutbackWeek = weekNumber % 4 === 0;

      // Calculate current week volume
      let weekVolume = weekDays.reduce(
        (sum: number, d: any) => sum + (d.target_distance_km || d.targetDistanceKm || 0),
        0
      );

      // Check and enforce ramp rate
      const maxAllowedVolume = this.calculateMaxAllowedVolume(
        previousWeekVolume,
        context.questionnaire.experienceLevel,
        isCutbackWeek
      );

      if (weekVolume > maxAllowedVolume) {
        const scaleFactor = maxAllowedVolume / weekVolume;
        weekDays.forEach((day: any) => {
          const distKey = day.target_distance_km !== undefined ? 'target_distance_km' : 'targetDistanceKm';
          if (day[distKey]) {
            // Round down so we don't exceed caps due to rounding
            day[distKey] = this.roundDown(day[distKey] * scaleFactor);
          }
        });
        weekVolume = maxAllowedVolume;
      }

      // Check and enforce long run constraint
      const longRun = weekDays.find(
        (d: any) => (d.type || d.workoutType)?.toLowerCase() === 'long_run'
      );
      if (longRun) {
        const distKey = longRun.target_distance_km !== undefined ? 'target_distance_km' : 'targetDistanceKm';
        const percent = LONG_RUN_MAX_PERCENT[context.questionnaire.experienceLevel];
        const longRunDist = longRun[distKey] || 0;
        // Cap long run as a % of *total* weekly volume. Since total includes the long run itself,
        // compute the equivalent cap based on the rest-of-week volume:
        // longRun <= percent * (other + longRun) => longRun <= other * percent / (1 - percent)
        const otherVolume = Math.max(0, weekVolume - longRunDist);
        const maxLongRun = percent >= 1 ? weekVolume : (otherVolume * percent) / (1 - percent);
        if (longRun[distKey] > maxLongRun) {
          // Round down so we don't exceed caps due to rounding
          longRun[distKey] = this.roundDown(maxLongRun);
        }
      }

      // Ensure recovery days between hard workouts
      const correctedWeek = this.ensureRecoveryDays(
        weekDays,
        context.questionnaire.experienceLevel
      );

      // Normalize and add to result
      correctedWeek.forEach((day: any) => {
        validated.push(this.normalizeDay(day));
      });

      // Update previous week volume (don't count cutback for progression baseline)
      if (!isCutbackWeek) {
        previousWeekVolume = weekVolume;
      }
    });

    return validated;
  }

  /**
   * Check safety guardrails and return violations
   */
  checkSafetyGuardrails(days: PlanDay[], questionnaire: QuestionnaireData): SafetyCheckResult {
    const violations: SafetyViolation[] = [];
    const corrections: Record<number, Partial<PlanDay>> = {};

    // Get race day date for comparison (normalize to date string only)
    const raceDate = questionnaire.goalDate?.split('T')[0];

    days.forEach((day, index) => {
      // Check if this is race day - don't apply distance caps to race day
      const isRaceDay = this.isRaceDay(day, raceDate);

      // Check for excessive single-day volume (skip race day)
      if (!isRaceDay && day.targetDistanceKm && day.targetDistanceKm > questionnaire.longestLongRunKm * 1.15) {
        violations.push({
          type: 'excessive_distance',
          message: `${day.date}: Distance ${day.targetDistanceKm}km exceeds safe progression from longest run (${questionnaire.longestLongRunKm}km)`,
          severity: 'error',
          dayIndex: index,
        });
        corrections[index] = {
          targetDistanceKm: round(questionnaire.longestLongRunKm * 1.1),
        };
      }

      // Check for consecutive hard days
      if (index > 0) {
        const prevDay = days[index - 1];
        if (this.isHardDay(day) && this.isHardDay(prevDay)) {
          violations.push({
            type: 'consecutive_hard_days',
            message: `${prevDay.date} and ${day.date}: Back-to-back hard sessions may increase injury risk`,
            severity: 'warning',
            dayIndex: index,
          });
        }
      }

      // Check for too many hard days in a week
      const weekDays = this.getDaysInSameWeek(days, index);
      const hardDaysCount = weekDays.filter(d => this.isHardDay(d)).length;
      if (hardDaysCount > 3 && questionnaire.experienceLevel !== 'advanced') {
        violations.push({
          type: 'too_many_hard_days',
          message: `Week containing ${day.date}: ${hardDaysCount} hard sessions may be excessive`,
          severity: 'warning',
          dayIndex: index,
        });
      }
    });

    return {
      violations,
      canAutoCorrect: violations.every(v => v.severity !== 'error' || corrections[v.dayIndex!] !== undefined),
      corrections,
    };
  }

  /**
   * Check if recent check-ins indicate injury risk
   */
  checkInjuryRisk(checkIns: Array<{ soreness: number; date: string }>): {
    atRisk: boolean;
    message: string | null;
  } {
    if (checkIns.length < 3) {
      return { atRisk: false, message: null };
    }

    // Sort by date descending
    const sorted = [...checkIns].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    // Check if soreness is increasing over last 3 days
    const recent = sorted.slice(0, 3);
    const isIncreasing = recent.every((checkIn, i) => {
      if (i === recent.length - 1) return true;
      return checkIn.soreness >= recent[i + 1].soreness;
    });

    const averageSoreness = recent.reduce((sum, c) => sum + c.soreness, 0) / recent.length;

    // Prefer trend-based messaging when soreness is increasing
    const delta = recent[0].soreness - recent[recent.length - 1].soreness;
    if (isIncreasing && (averageSoreness >= 3 || delta >= 1)) {
      return {
        atRisk: true,
        message: 'Soreness has increased over the past 3 days. Consider taking an extra rest day.',
      };
    }

    if (recent[0].soreness >= 4) {
      return {
        atRisk: true,
        message: 'High soreness level reported. Recommend rest or very easy activity.',
      };
    }

    return { atRisk: false, message: null };
  }

  /**
   * Calculate the maximum allowed volume for a week
   */
  private calculateMaxAllowedVolume(
    previousVolume: number,
    experience: ExperienceLevel,
    isCutback: boolean
  ): number {
    if (isCutback) {
      return previousVolume * 0.75;
    }
    const maxRamp = RAMP_RATES[experience];
    // Round down to avoid exceeding limits due to rounding
    return this.roundDown(previousVolume * (1 + maxRamp));
  }

  /**
   * Check if a day is the race day
   * Race day should not have distance capped by safety rules
   */
  private isRaceDay(day: PlanDay | any, raceDate?: string): boolean {
    // Check by date match
    const dayDate = day.date?.split('T')[0];
    if (raceDate && dayDate === raceDate) {
      return true;
    }

    // Check by title containing "RACE" (case insensitive)
    const title = (day.title || '').toUpperCase();
    if (title.includes('RACE')) {
      return true;
    }

    // Check by workout type being 'race'
    const type = (day.workoutType || day.type || '').toLowerCase();
    if (type === 'race') {
      return true;
    }

    return false;
  }

  /**
   * Check if a workout day is considered "hard"
   */
  private isHardDay(day: PlanDay | any): boolean {
    const type = (day.workoutType || day.type || '').toLowerCase();
    return ['workout', 'long_run', 'race'].includes(type);
  }

  /**
   * Group days into weeks
   */
  private groupByWeek(days: any[]): any[][] {
    const weeks: any[][] = [];
    let currentWeek: any[] = [];

    days.forEach((day, index) => {
      currentWeek.push(day);
      if (currentWeek.length === 7 || index === days.length - 1) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
    });

    return weeks;
  }

  /**
   * Get all days in the same week as the given index
   */
  private getDaysInSameWeek(days: PlanDay[], index: number): PlanDay[] {
    const weekStart = Math.floor(index / 7) * 7;
    return days.slice(weekStart, Math.min(weekStart + 7, days.length));
  }

  /**
   * Ensure adequate recovery between hard workouts
   */
  private ensureRecoveryDays(weekDays: any[], experience: ExperienceLevel): any[] {
    const minRecovery = MIN_RECOVERY_DAYS[experience];
    const result = [...weekDays];

    for (let i = 1; i < result.length; i++) {
      if (this.isHardDay(result[i])) {
        // Look back to find last hard day
        let lastHardIndex = -1;
        for (let j = i - 1; j >= 0 && j >= i - minRecovery; j--) {
          if (this.isHardDay(result[j])) {
            lastHardIndex = j;
            break;
          }
        }

        // If hard day is too close, convert current to easy
        if (lastHardIndex !== -1 && i - lastHardIndex < minRecovery + 1) {
          const typeKey = result[i].type !== undefined ? 'type' : 'workoutType';
          result[i] = {
            ...result[i],
            [typeKey]: 'easy',
            title: 'Recovery Run',
            description: 'Easy recovery run - adjusted for adequate recovery between hard sessions',
          };
        }
      }
    }

    return result;
  }

  /**
   * Normalize a raw day object to the standard PlanDay format
   */
  private normalizeDay(rawDay: any): NormalizedDay {
    // Normalize workout type: lowercase and convert hyphens to underscores
    const rawType = (rawDay.type || rawDay.workoutType || 'easy').toLowerCase().replace(/-/g, '_');
    // Map common variations to valid types
    const typeMap: Record<string, WorkoutType> = {
      'easy': 'easy',
      'easy_run': 'easy',
      'recovery': 'easy',
      'workout': 'workout',
      'quality': 'workout',
      'tempo': 'workout',
      'intervals': 'workout',
      'interval': 'workout',
      'threshold': 'workout',
      'long_run': 'long_run',
      'long': 'long_run',
      'rest': 'rest',
      'rest_day': 'rest',
      'off': 'rest',
      'cross_train': 'cross_train',
      'cross_training': 'cross_train',
      'xt': 'cross_train',
    };
    const workoutType = typeMap[rawType] || 'easy' as WorkoutType;

    return {
      id: rawDay.id || '',
      planId: rawDay.plan_id || rawDay.planId || '',
      weekId: rawDay.week_id || rawDay.weekId || '',
      date: rawDay.date,
      dayOfWeek: new Date(rawDay.date).getDay(),
      workoutType,
      title: rawDay.title || this.getDefaultTitle(workoutType),
      description: rawDay.description || null,
      purpose: rawDay.purpose || null,
      targetDistanceKm: rawDay.target_distance_km ?? rawDay.targetDistanceKm ?? null,
      targetDurationMin: rawDay.target_duration_min ?? rawDay.targetDurationMin ?? null,
      warmupMin: rawDay.warmup_min ?? rawDay.warmupMin ?? null,
      cooldownMin: rawDay.cooldown_min ?? rawDay.cooldownMin ?? null,
      targetMetric: rawDay.target_metric ?? rawDay.targetMetric ?? null,
      targetZones: rawDay.target_zones ?? rawDay.targetZones ?? null,
      structuredSteps: rawDay.structured_steps ?? rawDay.structuredSteps ?? null,
      exportStatus: {},
      status: 'scheduled',
      completedActivityId: null,
      notes: rawDay.notes || null,
      safetyWarnings: [],
    };
  }

  private getDefaultTitle(workoutType: WorkoutType): string {
    const titles: Record<WorkoutType, string> = {
      easy: 'Easy Run',
      workout: 'Quality Workout',
      long_run: 'Long Run',
      rest: 'Rest Day',
      cross_train: 'Cross Training',
      race: 'Race',
    };
    return titles[workoutType] || 'Run';
  }
}
