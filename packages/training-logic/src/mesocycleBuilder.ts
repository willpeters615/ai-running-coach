import { GoalDistance, ExperienceLevel, Phase, PlanWeek } from '@ai-running-coach/shared-types';
import {
  TAPER_WEEKS,
  PHASE_DISTRIBUTION,
  MAX_WEEKLY_VOLUME,
  CUTBACK_FREQUENCY,
  CUTBACK_REDUCTION,
} from './constants';
import { addDays, weeksBetween, formatDate, round } from './utils';

export interface MesocycleConfig {
  startDate: Date;
  raceDate: Date;
  goalDistance: GoalDistance;
  startingVolumeKm: number;
  targetVolumeKm: number;
  experienceLevel: ExperienceLevel;
}

export interface MesocycleStructure {
  totalWeeks: number;
  weeks: PlanWeek[];
}

interface PhaseAllocation {
  phase: Phase;
  weeks: number;
}

export class MesocycleBuilder {
  /**
   * Build the mesocycle structure for a training plan
   */
  build(config: MesocycleConfig): MesocycleStructure {
    const totalWeeks = weeksBetween(config.startDate, config.raceDate);
    const taperWeeks = TAPER_WEEKS[config.goalDistance];
    const trainingWeeks = totalWeeks - taperWeeks - 1; // -1 for race week

    if (trainingWeeks < 4) {
      throw new Error('Plan must be at least 6 weeks long');
    }

    const phaseType = this.getPhaseType(trainingWeeks);
    const distribution = PHASE_DISTRIBUTION[phaseType];
    const phases = this.allocatePhases(trainingWeeks, distribution);

    const peakVolume = Math.min(
      config.targetVolumeKm * 1.1,
      MAX_WEEKLY_VOLUME[config.goalDistance][config.experienceLevel]
    );

    const weeks: PlanWeek[] = [];
    let currentDate = new Date(config.startDate);
    let weekNumber = 1;

    // Build training phase weeks
    for (const { phase, weeks: phaseWeeks } of phases) {
      for (let i = 0; i < phaseWeeks; i++) {
        const isCutback = weekNumber % CUTBACK_FREQUENCY === 0;
        const targetVolume = this.calculateVolumeForWeek(
          weekNumber,
          trainingWeeks,
          config.startingVolumeKm,
          peakVolume,
          isCutback
        );

        weeks.push(this.createWeek({
          weekNumber,
          startDate: currentDate,
          phase,
          isCutback,
          targetVolumeKm: targetVolume,
          goalDistance: config.goalDistance,
        }));

        currentDate = addDays(currentDate, 7);
        weekNumber++;
      }
    }

    // Build taper weeks
    for (let i = 0; i < taperWeeks; i++) {
      const taperReduction = 0.4 + (i * 0.2); // 40%, 60%, 80% of peak
      const targetVolume = round(peakVolume * (1 - taperReduction));

      weeks.push(this.createWeek({
        weekNumber,
        startDate: currentDate,
        phase: 'taper',
        isCutback: false,
        targetVolumeKm: targetVolume,
        goalDistance: config.goalDistance,
      }));

      currentDate = addDays(currentDate, 7);
      weekNumber++;
    }

    // Race week
    const lastTaperVolume = weeks[weeks.length - 1]?.targetVolumeKm ?? round(peakVolume * 0.2);
    weeks.push(this.createWeek({
      weekNumber,
      startDate: currentDate,
      phase: 'race',
      isCutback: false,
      // Race week should be the lightest week
      targetVolumeKm: Math.min(round(peakVolume * 0.15), round(lastTaperVolume * 0.8)),
      goalDistance: config.goalDistance,
    }));

    return { totalWeeks, weeks };
  }

  private getPhaseType(weeks: number): 'short' | 'medium' | 'long' {
    if (weeks <= 10) return 'short';
    if (weeks <= 16) return 'medium';
    return 'long';
  }

  private allocatePhases(totalWeeks: number, distribution: readonly number[]): PhaseAllocation[] {
    const phases: Phase[] = ['base', 'build1', 'build2', 'peak'];
    const allocations: PhaseAllocation[] = [];
    let remainingWeeks = totalWeeks;

    phases.forEach((phase, index) => {
      let weeks: number;
      if (index === phases.length - 1) {
        // Last phase gets remaining weeks
        weeks = remainingWeeks;
      } else {
        weeks = Math.round(totalWeeks * distribution[index]);
        // Ensure at least 1 week per phase
        weeks = Math.max(1, Math.min(weeks, remainingWeeks - (phases.length - index - 1)));
      }

      allocations.push({ phase, weeks });
      remainingWeeks -= weeks;
    });

    return allocations;
  }

  private calculateVolumeForWeek(
    weekNumber: number,
    totalTrainingWeeks: number,
    startVolume: number,
    peakVolume: number,
    isCutback: boolean
  ): number {
    // Calculate base progression
    const progress = (weekNumber - 1) / Math.max(1, totalTrainingWeeks - 1);
    // Slightly accelerate progression in later phases
    const acceleratedProgress = Math.pow(progress, 0.85);
    const baseVolume = startVolume + (peakVolume - startVolume) * acceleratedProgress;

    if (isCutback) {
      return round(baseVolume * (1 - CUTBACK_REDUCTION));
    }

    return round(baseVolume);
  }

  private createWeek(params: {
    weekNumber: number;
    startDate: Date;
    phase: Phase;
    isCutback: boolean;
    targetVolumeKm: number;
    goalDistance: GoalDistance;
  }): PlanWeek {
    const endDate = addDays(params.startDate, 6);

    return {
      id: '', // Will be assigned by database
      planId: '',
      weekNumber: params.weekNumber,
      startDate: formatDate(params.startDate),
      endDate: formatDate(endDate),
      phase: params.phase,
      isCutback: params.isCutback,
      targetVolumeKm: params.targetVolumeKm,
      actualVolumeKm: null,
      intensityFocus: this.getIntensityFocus(params.phase, params.goalDistance),
      notes: this.getWeekNotes(params.phase, params.isCutback, params.weekNumber),
      createdAt: new Date().toISOString(),
    };
  }

  private getIntensityFocus(phase: Phase, goalDistance: GoalDistance): string {
    const focusMap: Record<Phase, Record<GoalDistance, string>> = {
      base: {
        '5k': 'aerobic_endurance',
        '10k': 'aerobic_endurance',
        'half': 'aerobic_endurance',
        'marathon': 'aerobic_endurance',
        'ultra': 'aerobic_endurance',
      },
      build1: {
        '5k': 'tempo_threshold',
        '10k': 'tempo_threshold',
        'half': 'tempo_threshold',
        'marathon': 'marathon_pace',
        'ultra': 'long_endurance',
      },
      build2: {
        '5k': 'vo2max_intervals',
        '10k': 'vo2max_threshold',
        'half': 'threshold_tempo',
        'marathon': 'marathon_pace_long',
        'ultra': 'back_to_back_long',
      },
      peak: {
        '5k': 'race_specific_speed',
        '10k': 'race_specific',
        'half': 'half_marathon_pace',
        'marathon': 'marathon_simulation',
        'ultra': 'ultra_simulation',
      },
      taper: {
        '5k': 'race_pace_sharpening',
        '10k': 'race_pace_sharpening',
        'half': 'race_pace_sharpening',
        'marathon': 'race_pace_sharpening',
        'ultra': 'race_pace_sharpening',
      },
      race: {
        '5k': 'race_execution',
        '10k': 'race_execution',
        'half': 'race_execution',
        'marathon': 'race_execution',
        'ultra': 'race_execution',
      },
    };

    return focusMap[phase][goalDistance];
  }

  private getWeekNotes(phase: Phase, isCutback: boolean, weekNumber: number): string {
    if (isCutback) {
      return 'Recovery week - reduced volume to allow adaptation';
    }

    const phaseNotes: Record<Phase, string> = {
      base: 'Focus on building aerobic base with easy running',
      build1: 'Introducing quality sessions while building volume',
      build2: 'Race-specific preparation with key workouts',
      peak: 'Peak fitness - highest quality training',
      taper: 'Reducing volume while maintaining intensity',
      race: 'Race week - stay fresh and trust your training',
    };

    return phaseNotes[phase];
  }

  /**
   * Validate that a mesocycle config is reasonable
   */
  validate(config: MesocycleConfig): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    const totalWeeks = weeksBetween(config.startDate, config.raceDate);
    if (totalWeeks < 6) {
      errors.push('Plan must be at least 6 weeks long');
    }
    if (totalWeeks > 52) {
      errors.push('Plan cannot be longer than 52 weeks');
    }

    if (config.startingVolumeKm < 5) {
      errors.push('Starting volume must be at least 5km per week');
    }

    const maxVolume = MAX_WEEKLY_VOLUME[config.goalDistance][config.experienceLevel];
    if (config.targetVolumeKm > maxVolume * 1.2) {
      errors.push(`Target volume exceeds safe limits for ${config.experienceLevel} ${config.goalDistance} training`);
    }

    if (config.startDate >= config.raceDate) {
      errors.push('Start date must be before race date');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}
