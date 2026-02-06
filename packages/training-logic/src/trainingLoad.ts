import { WorkoutType, Activity } from '@ai-running-coach/shared-types';
import { ACWR_THRESHOLDS, WORKOUT_LOAD_MULTIPLIERS } from './constants';
import { round, average, metersToKm } from './utils';

export interface TrainingLoadData {
  date: string;
  distanceKm: number;
  durationMin: number;
  workoutType: WorkoutType;
  rpe?: number;
}

export interface TrainingLoadResult {
  acute: number;        // Last 7 days
  chronic: number;      // Last 28 days
  ratio: number;        // ACWR (Acute:Chronic Workload Ratio)
  status: 'low' | 'optimal' | 'high' | 'very_high';
  weeklyTrend: 'increasing' | 'stable' | 'decreasing';
  recommendation: string;
}

export interface DailyLoad {
  date: string;
  load: number;
  cumulative7Day: number;
  cumulative28Day: number;
}

export class TrainingLoadCalculator {
  /**
   * Calculate training load for a single workout
   */
  calculateWorkoutLoad(data: TrainingLoadData): number {
    const typeMultiplier = WORKOUT_LOAD_MULTIPLIERS[data.workoutType] || 1.0;
    const rpeMultiplier = data.rpe ? (data.rpe / 5) : 1.0; // Normalize RPE to ~1.0 at RPE 5

    // Training load = distance * duration factor * type multiplier * RPE
    const durationFactor = Math.sqrt(data.durationMin / 60); // Diminishing returns for longer runs
    const baseLoad = data.distanceKm * durationFactor * typeMultiplier;

    return round(baseLoad * rpeMultiplier, 1);
  }

  /**
   * Calculate acute and chronic training loads
   */
  calculateACWR(workouts: TrainingLoadData[]): TrainingLoadResult {
    if (workouts.length === 0) {
      return {
        acute: 0,
        chronic: 0,
        ratio: 0,
        status: 'low',
        weeklyTrend: 'stable',
        recommendation: 'No recent training data available',
      };
    }

    // Sort by date descending
    const sorted = [...workouts].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    // Calculate daily loads
    const dailyLoads = sorted.map(w => this.calculateWorkoutLoad(w));

    // Acute load (last 7 days)
    const acuteWorkouts = sorted.slice(0, 7);
    const acute = acuteWorkouts.reduce(
      (sum, w) => sum + this.calculateWorkoutLoad(w),
      0
    );

    // Chronic load (last 28 days, averaged per week)
    const chronicWorkouts = sorted.slice(0, 28);
    const chronicTotal = chronicWorkouts.reduce(
      (sum, w) => sum + this.calculateWorkoutLoad(w),
      0
    );
    const weeksOfData = Math.min(4, Math.ceil(chronicWorkouts.length / 7));
    const chronic = chronicTotal / weeksOfData;

    // Calculate ACWR
    const ratio = chronic > 0 ? round(acute / chronic, 2) : 0;

    // Determine status
    const status = this.getStatus(ratio);

    // Calculate weekly trend
    const weeklyTrend = this.calculateWeeklyTrend(sorted);

    // Generate recommendation
    const recommendation = this.generateRecommendation(status, ratio, weeklyTrend);

    return {
      acute: round(acute, 1),
      chronic: round(chronic, 1),
      ratio,
      status,
      weeklyTrend,
      recommendation,
    };
  }

  /**
   * Calculate load from completed activities
   */
  calculateFromActivities(activities: Activity[]): TrainingLoadResult {
    const workoutData: TrainingLoadData[] = activities.map(a => ({
      date: a.startedAt.split('T')[0],
      distanceKm: metersToKm(a.distanceMeters || 0),
      durationMin: (a.durationSeconds || 0) / 60,
      workoutType: this.inferWorkoutType(a),
      rpe: undefined, // Would need to join with check-ins
    }));

    return this.calculateACWR(workoutData);
  }

  /**
   * Project future load based on planned workouts
   */
  projectFutureLoad(
    currentLoad: TrainingLoadResult,
    plannedWorkouts: TrainingLoadData[]
  ): {
    projectedRatio: number;
    projectedStatus: 'low' | 'optimal' | 'high' | 'very_high';
    warning: string | null;
  } {
    const plannedLoad = plannedWorkouts.reduce(
      (sum, w) => sum + this.calculateWorkoutLoad(w),
      0
    );

    // Simplified projection: assume chronic stays similar
    const projectedAcute = (currentLoad.acute * 0.5) + plannedLoad;
    const projectedRatio = currentLoad.chronic > 0
      ? round(projectedAcute / currentLoad.chronic, 2)
      : 0;

    const projectedStatus = this.getStatus(projectedRatio);

    let warning: string | null = null;
    if (projectedRatio > ACWR_THRESHOLDS.high) {
      warning = 'Planned workouts may significantly increase injury risk. Consider reducing volume.';
    } else if (projectedRatio > ACWR_THRESHOLDS.optimal_high) {
      warning = 'Training load is getting high. Monitor fatigue closely.';
    }

    return {
      projectedRatio,
      projectedStatus,
      warning,
    };
  }

  /**
   * Get monotony and strain metrics
   */
  calculateMonotonyAndStrain(weeklyLoads: number[]): {
    monotony: number;
    strain: number;
    recommendation: string;
  } {
    if (weeklyLoads.length < 7) {
      return {
        monotony: 0,
        strain: 0,
        recommendation: 'Insufficient data for analysis',
      };
    }

    const avg = average(weeklyLoads);
    const stdDev = Math.sqrt(
      weeklyLoads.reduce((sum, load) => sum + Math.pow(load - avg, 2), 0) / weeklyLoads.length
    );

    const monotony = stdDev > 0 ? round(avg / stdDev, 2) : 0;
    const weeklyTotal = weeklyLoads.reduce((a, b) => a + b, 0);
    const strain = round(weeklyTotal * monotony, 1);

    let recommendation = '';
    if (monotony > 2.0) {
      recommendation = 'Training is too uniform. Add more variety in workout intensity.';
    } else if (strain > 4000) {
      recommendation = 'High training strain detected. Ensure adequate recovery.';
    } else {
      recommendation = 'Training load distribution looks healthy.';
    }

    return { monotony, strain, recommendation };
  }

  private getStatus(ratio: number): 'low' | 'optimal' | 'high' | 'very_high' {
    if (ratio < ACWR_THRESHOLDS.low) return 'low';
    if (ratio <= ACWR_THRESHOLDS.optimal_high) return 'optimal';
    if (ratio <= ACWR_THRESHOLDS.high) return 'high';
    return 'very_high';
  }

  private calculateWeeklyTrend(
    workouts: TrainingLoadData[]
  ): 'increasing' | 'stable' | 'decreasing' {
    if (workouts.length < 14) return 'stable';

    const thisWeek = workouts.slice(0, 7);
    const lastWeek = workouts.slice(7, 14);

    const thisWeekLoad = thisWeek.reduce(
      (sum, w) => sum + this.calculateWorkoutLoad(w),
      0
    );
    const lastWeekLoad = lastWeek.reduce(
      (sum, w) => sum + this.calculateWorkoutLoad(w),
      0
    );

    const change = lastWeekLoad > 0
      ? (thisWeekLoad - lastWeekLoad) / lastWeekLoad
      : 0;

    if (change > 0.1) return 'increasing';
    if (change < -0.1) return 'decreasing';
    return 'stable';
  }

  private generateRecommendation(
    status: string,
    ratio: number,
    trend: string
  ): string {
    if (status === 'very_high') {
      return 'Training load is very high! Consider taking extra rest to prevent injury.';
    }
    if (status === 'high') {
      return 'Training load is elevated. Monitor fatigue and consider lighter sessions.';
    }
    if (status === 'low') {
      if (trend === 'decreasing') {
        return 'Training load is low and decreasing. Consider gradually increasing volume.';
      }
      return 'Training load is below optimal. Safe to increase training if feeling good.';
    }
    if (trend === 'increasing' && ratio > 1.1) {
      return 'Good progress! Load is increasing appropriately within safe limits.';
    }
    return 'Training load is in the optimal zone. Keep up the good work!';
  }

  private inferWorkoutType(activity: Activity): WorkoutType {
    const name = (activity.name || '').toLowerCase();

    if (name.includes('long') || name.includes('lsr')) return 'long_run';
    if (name.includes('tempo') || name.includes('threshold') || name.includes('interval')) {
      return 'workout';
    }
    if (name.includes('recovery') || name.includes('easy')) return 'easy';
    if (name.includes('race')) return 'race';

    // Infer from pace if available
    if (activity.avgPaceSecondsPerKm && activity.durationSeconds) {
      // Rough heuristic: longer runs at easy pace = long run
      const durationMin = activity.durationSeconds / 60;
      if (durationMin > 75) return 'long_run';
    }

    return 'easy'; // Default
  }
}
