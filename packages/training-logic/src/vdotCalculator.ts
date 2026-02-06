import { goalDistanceToKm, round, formatPace } from './utils';

/**
 * VDOT Calculator based on Jack Daniels' Running Formula
 * VDOT is a measure of running ability that can predict race times and training paces
 */

// VDOT lookup table (simplified - real implementation would have more granular values)
const VDOT_TABLE: Record<number, { '5k': number; '10k': number; half: number; marathon: number }> = {
  30: { '5k': 1860, '10k': 3900, half: 8580, marathon: 18000 },
  35: { '5k': 1620, '10k': 3420, half: 7560, marathon: 15900 },
  40: { '5k': 1440, '10k': 3060, half: 6780, marathon: 14280 },
  45: { '5k': 1296, '10k': 2760, half: 6120, marathon: 12960 },
  50: { '5k': 1176, '10k': 2508, half: 5580, marathon: 11820 },
  55: { '5k': 1080, '10k': 2304, half: 5136, marathon: 10920 },
  60: { '5k': 996, '10k': 2130, half: 4752, marathon: 10140 },
  65: { '5k': 924, '10k': 1980, half: 4428, marathon: 9480 },
  70: { '5k': 864, '10k': 1854, half: 4152, marathon: 8910 },
  75: { '5k': 810, '10k': 1740, half: 3906, marathon: 8400 },
  80: { '5k': 762, '10k': 1638, half: 3690, marathon: 7950 },
  85: { '5k': 720, '10k': 1548, half: 3498, marathon: 7560 },
};

// Training pace percentages of VDOT pace
const TRAINING_PACE_FACTORS = {
  easy: { min: 1.25, max: 1.35 },      // 65-75% of VO2max
  marathon: { min: 1.06, max: 1.10 },   // ~80% of VO2max
  threshold: { min: 0.97, max: 1.02 },  // ~88% of VO2max
  interval: { min: 0.91, max: 0.95 },   // ~95-100% of VO2max
  repetition: { min: 0.85, max: 0.90 }, // >100% of VO2max
};

export interface TrainingPaces {
  easy: { min: number; max: number; display: string };
  marathon: { min: number; max: number; display: string };
  threshold: { min: number; max: number; display: string };
  interval: { min: number; max: number; display: string };
  repetition: { min: number; max: number; display: string };
}

export interface RacePredictions {
  '5k': { seconds: number; display: string };
  '10k': { seconds: number; display: string };
  half: { seconds: number; display: string };
  marathon: { seconds: number; display: string };
}

export class VDOTCalculator {
  /**
   * Calculate VDOT from a race result
   */
  calculateVDOT(distanceKm: number, timeSeconds: number): number {
    // Simplified VDOT calculation
    // Real formula is more complex, this is an approximation
    const velocity = distanceKm / (timeSeconds / 3600); // km/h
    const percentVO2max = this.getPercentVO2max(distanceKm);
    const vo2 = this.velocityToVO2(velocity);
    const vdot = vo2 / percentVO2max;

    return round(vdot, 1);
  }

  /**
   * Calculate VDOT from a goal race time
   */
  calculateVDOTFromGoal(goalDistance: string, goalTimeSeconds: number): number {
    const distanceKm = goalDistanceToKm(goalDistance);
    return this.calculateVDOT(distanceKm, goalTimeSeconds);
  }

  /**
   * Get predicted race times based on VDOT
   */
  predictRaceTimes(vdot: number): RacePredictions {
    // Interpolate from VDOT table
    const lowerVDOT = Math.floor(vdot / 5) * 5;
    const upperVDOT = lowerVDOT + 5;
    const fraction = (vdot - lowerVDOT) / 5;

    const lower = VDOT_TABLE[Math.max(30, Math.min(85, lowerVDOT))];
    const upper = VDOT_TABLE[Math.max(30, Math.min(85, upperVDOT))];

    const interpolate = (dist: '5k' | '10k' | 'half' | 'marathon'): number => {
      return Math.round(lower[dist] + (upper[dist] - lower[dist]) * fraction);
    };

    return {
      '5k': {
        seconds: interpolate('5k'),
        display: this.formatTime(interpolate('5k')),
      },
      '10k': {
        seconds: interpolate('10k'),
        display: this.formatTime(interpolate('10k')),
      },
      half: {
        seconds: interpolate('half'),
        display: this.formatTime(interpolate('half')),
      },
      marathon: {
        seconds: interpolate('marathon'),
        display: this.formatTime(interpolate('marathon')),
      },
    };
  }

  /**
   * Get training paces based on VDOT
   */
  getTrainingPaces(vdot: number): TrainingPaces {
    // Calculate base pace from 5k prediction
    const predicted5k = this.predictRaceTimes(vdot)['5k'].seconds;
    const basePacePerKm = predicted5k / 5; // seconds per km at 5k race pace

    const calculatePace = (factor: { min: number; max: number }) => {
      const min = basePacePerKm * factor.min;
      const max = basePacePerKm * factor.max;
      return {
        min: round(min, 0),
        max: round(max, 0),
        display: `${formatPace(min / 60)} - ${formatPace(max / 60)}/km`,
      };
    };

    return {
      easy: calculatePace(TRAINING_PACE_FACTORS.easy),
      marathon: calculatePace(TRAINING_PACE_FACTORS.marathon),
      threshold: calculatePace(TRAINING_PACE_FACTORS.threshold),
      interval: calculatePace(TRAINING_PACE_FACTORS.interval),
      repetition: calculatePace(TRAINING_PACE_FACTORS.repetition),
    };
  }

  /**
   * Estimate VDOT improvement over time with consistent training
   */
  estimateVDOTProgress(
    currentVDOT: number,
    weeksOfTraining: number,
    trainingConsistency: number // 0-1
  ): number {
    // Typical improvement is 1-2 VDOT points per 6-8 weeks of consistent training
    // Diminishing returns at higher VDOT values
    const maxImprovement = currentVDOT < 50 ? 0.4 : currentVDOT < 60 ? 0.3 : 0.2;
    const weeklyImprovement = maxImprovement * trainingConsistency;
    const projectedVDOT = currentVDOT + weeklyImprovement * weeksOfTraining;

    // Cap at realistic maximum
    return round(Math.min(projectedVDOT, 85), 1);
  }

  private velocityToVO2(velocityKmH: number): number {
    // Simplified VO2 calculation
    return 0.182258 * velocityKmH * 1000 / 60 + 3.5;
  }

  private getPercentVO2max(distanceKm: number): number {
    // Approximate %VO2max sustainable at different distances
    if (distanceKm <= 5) return 0.95;
    if (distanceKm <= 10) return 0.90;
    if (distanceKm <= 21.1) return 0.85;
    return 0.80; // Marathon
  }

  private formatTime(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }
}
