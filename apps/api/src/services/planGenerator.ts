import { v4 as uuidv4 } from 'uuid';
import {
  QuestionnaireData,
  Plan,
  PlanWeek,
  PlanDay,
  CreatePlanResponse,
} from '@ai-running-coach/shared-types';
import { MesocycleBuilder } from '@ai-running-coach/training-logic';
import { RulesEngine } from '@ai-running-coach/training-logic';
import { aiService } from '../ai/index.js';
import { supabaseAdmin } from '../config/supabase.js';
import { loggers } from '../utils/logger.js';

const log = loggers.planGenerator;

export class PlanGeneratorService {
  private mesocycleBuilder = new MesocycleBuilder();
  private rulesEngine = new RulesEngine();

  async generatePlan(
    userId: string,
    questionnaire: QuestionnaireData
  ): Promise<CreatePlanResponse> {
    const endTimer = log.startTimer('generatePlan');

    log.info('Starting plan generation', {
      userId,
      goalDistance: questionnaire.goalDistance,
      goalDate: questionnaire.goalDate,
      experienceLevel: questionnaire.experienceLevel,
    });

    // 1. Build mesocycle structure (deterministic)
    const mesocycleConfig = {
      startDate: new Date(),
      raceDate: new Date(questionnaire.goalDate),
      goalDistance: questionnaire.goalDistance,
      startingVolumeKm: questionnaire.currentWeeklyKm,
      targetVolumeKm: this.calculateTargetVolume(questionnaire),
      experienceLevel: questionnaire.experienceLevel,
    };

    log.debug('Mesocycle config', { mesocycleConfig });

    // Validate mesocycle config
    const validation = this.mesocycleBuilder.validate(mesocycleConfig);
    if (!validation.valid) {
      log.error('Invalid mesocycle config', null, { errors: validation.errors });
      throw new Error(`Invalid plan configuration: ${validation.errors.join(', ')}`);
    }

    const mesocycle = this.mesocycleBuilder.build(mesocycleConfig);
    log.info('Mesocycle built', {
      totalWeeks: mesocycle.weeks.length,
      phases: [...new Set(mesocycle.weeks.map(w => w.phase))],
    });

    // 2. Generate plan with AI
    log.info('Calling AI to generate plan...');
    const aiTimer = log.startTimer('AI plan generation');
    const aiOutput = await aiService.generatePlan({
      questionnaire,
      mesocycleStructure: mesocycle.weeks,
    });
    aiTimer();

    log.info('AI plan generated', {
      daysGenerated: aiOutput.days?.length || 0,
      summary: aiOutput.summary?.substring(0, 100),
    });

    // 3. Validate and correct with rules engine
    log.debug('Validating with rules engine');
    const validatedDays = this.rulesEngine.validateAndCorrect(aiOutput.days, {
      questionnaire,
      mesocycle,
    });

    log.info('Days validated', { validatedDaysCount: validatedDays.length });

    // 4. Check safety guardrails
    const safetyCheck = this.rulesEngine.checkSafetyGuardrails(
      validatedDays as unknown as PlanDay[],
      questionnaire
    );

    if (safetyCheck.violations.length > 0) {
      log.warn('Safety violations detected', {
        violationCount: safetyCheck.violations.length,
        violations: safetyCheck.violations.slice(0, 5),
      });
    }

    // Apply corrections if needed
    if (Object.keys(safetyCheck.corrections).length > 0) {
      log.info('Applying safety corrections', {
        correctionCount: Object.keys(safetyCheck.corrections).length,
      });
      Object.entries(safetyCheck.corrections).forEach(([index, corrections]) => {
        Object.assign(validatedDays[parseInt(index)], corrections);
      });
    }

    // Add safety warnings to affected days
    safetyCheck.violations.forEach(violation => {
      if (violation.dayIndex !== undefined && violation.severity === 'warning') {
        validatedDays[violation.dayIndex].safetyWarnings.push(violation.message);
      }
    });

    // 5. Save to database
    log.info('Saving plan to database');
    const plan = await this.savePlan(userId, questionnaire, mesocycle.weeks, validatedDays);

    endTimer();
    log.info('Plan generation complete', { planId: plan.plan.id });

    return plan;
  }

  private calculateTargetVolume(questionnaire: QuestionnaireData): number {
    // Calculate appropriate target volume based on goal and experience
    const baseTargets: Record<string, Record<string, number>> = {
      '5k': { beginner: 30, intermediate: 45, advanced: 60 },
      '10k': { beginner: 35, intermediate: 55, advanced: 75 },
      'half': { beginner: 45, intermediate: 65, advanced: 95 },
      'marathon': { beginner: 55, intermediate: 80, advanced: 110 },
      'ultra': { beginner: 70, intermediate: 100, advanced: 140 },
    };

    const target = baseTargets[questionnaire.goalDistance]?.[questionnaire.experienceLevel] || 60;

    // Don't set target lower than current volume
    return Math.max(target, questionnaire.currentWeeklyKm * 1.2);
  }

  private async savePlan(
    userId: string,
    questionnaire: QuestionnaireData,
    weeks: PlanWeek[],
    days: any[]
  ): Promise<CreatePlanResponse> {
    const planId = uuidv4();

    log.debug('Saving plan', { planId, userId, weeksCount: weeks.length, daysCount: days.length });

    // Create plan record
    const planData = {
      id: planId,
      user_id: userId,
      name: `${questionnaire.goalDistance.toUpperCase()} Training Plan`,
      goal_distance: questionnaire.goalDistance,
      goal_date: questionnaire.goalDate,
      goal_time_seconds: questionnaire.goalTimeSeconds,
      starting_weekly_km: questionnaire.currentWeeklyKm,
      target_weekly_km: this.calculateTargetVolume(questionnaire),
      experience_level: questionnaire.experienceLevel,
      workouts_per_week: questionnaire.workoutsPerWeek,
      questionnaire_data: questionnaire,
      status: 'active',
      auto_adapt_enabled: true,
    };

    log.dbQuery('INSERT', 'plans', { planId });
    const { data: plan, error: planError } = await supabaseAdmin
      .from('plans')
      .insert(planData)
      .select()
      .single();

    if (planError) {
      log.dbError('INSERT', 'plans', planError, { planId });
      throw new Error('Failed to create plan');
    }

    // Create week records
    const weekData = weeks.map((week, index) => ({
      id: uuidv4(),
      plan_id: planId,
      week_number: week.weekNumber,
      start_date: week.startDate,
      end_date: week.endDate,
      phase: week.phase,
      is_cutback: week.isCutback,
      target_volume_km: week.targetVolumeKm,
      intensity_focus: week.intensityFocus,
      notes: week.notes,
    }));

    log.dbQuery('INSERT', 'plan_weeks', { count: weekData.length });
    const { data: savedWeeks, error: weeksError } = await supabaseAdmin
      .from('plan_weeks')
      .insert(weekData)
      .select();

    if (weeksError) {
      log.dbError('INSERT', 'plan_weeks', weeksError, { planId });
      throw new Error('Failed to create plan weeks');
    }

    log.debug('Weeks saved', {
      count: savedWeeks.length,
      dateRanges: savedWeeks.map((w: any) => `${w.start_date} to ${w.end_date}`),
    });

    // Create day records with proper week mapping
    let orphanedDays = 0;
    const dayData = days.map((day, index) => {
      // Find which week this day belongs to
      let weekId: string | null = null;
      const dayDate = new Date(day.date);

      for (const week of savedWeeks) {
        const weekStart = new Date(week.start_date);
        const weekEnd = new Date(week.end_date);
        // Set times to midnight for accurate date comparison
        weekStart.setHours(0, 0, 0, 0);
        weekEnd.setHours(23, 59, 59, 999);
        dayDate.setHours(12, 0, 0, 0);

        if (dayDate >= weekStart && dayDate <= weekEnd) {
          weekId = week.id;
          break;
        }
      }

      if (!weekId) {
        orphanedDays++;
        log.warn('Day has no matching week', {
          dayDate: day.date,
          dayIndex: index,
          availableWeeks: savedWeeks.map((w: any) => ({
            start: w.start_date,
            end: w.end_date,
          })),
        });
        // Assign to the closest week instead of leaving empty
        const closestWeek = savedWeeks.reduce((closest: any, week: any) => {
          const weekStart = new Date(week.start_date);
          const diff = Math.abs(dayDate.getTime() - weekStart.getTime());
          if (!closest || diff < closest.diff) {
            return { week, diff };
          }
          return closest;
        }, null);
        weekId = closestWeek?.week?.id || savedWeeks[0].id;
        log.debug('Assigned orphaned day to closest week', { dayDate: day.date, weekId });
      }

      return {
        id: uuidv4(),
        plan_id: planId,
        week_id: weekId,
        date: day.date,
        day_of_week: new Date(day.date).getDay(),
        workout_type: day.workoutType,
        title: day.title,
        description: day.description,
        purpose: day.purpose,
        target_distance_km: day.targetDistanceKm,
        target_duration_min: day.targetDurationMin,
        warmup_min: day.warmupMin,
        cooldown_min: day.cooldownMin,
        target_metric: day.targetMetric,
        target_zones: day.targetZones,
        structured_steps: day.structuredSteps,
        export_status: {},
        status: 'scheduled',
        notes: day.notes,
        safety_warnings: day.safetyWarnings || [],
      };
    });

    if (orphanedDays > 0) {
      log.warn(`${orphanedDays} days had no matching week and were assigned to closest week`);
    }

    log.dbQuery('INSERT', 'plan_days', { count: dayData.length });
    const { data: savedDays, error: daysError } = await supabaseAdmin
      .from('plan_days')
      .insert(dayData)
      .select();

    if (daysError) {
      log.dbError('INSERT', 'plan_days', daysError, {
        planId,
        sampleDay: dayData[0],
        dayCount: dayData.length,
      });
      throw new Error('Failed to create plan days');
    }

    log.info('Plan saved successfully', {
      planId,
      weeksCount: savedWeeks.length,
      daysCount: savedDays.length,
    });

    // Transform to response format
    return {
      plan: this.transformPlan(plan),
      weeks: savedWeeks.map((w: any) => this.transformWeek(w)),
      days: savedDays.map((d: any) => this.transformDay(d)),
    };
  }

  private transformPlan(data: any): Plan {
    return {
      id: data.id,
      userId: data.user_id,
      name: data.name,
      goalDistance: data.goal_distance,
      goalDate: data.goal_date,
      goalTimeSeconds: data.goal_time_seconds,
      startingWeeklyKm: data.starting_weekly_km,
      targetWeeklyKm: data.target_weekly_km,
      experienceLevel: data.experience_level,
      workoutsPerWeek: data.workouts_per_week,
      questionnaireData: data.questionnaire_data,
      status: data.status,
      autoAdaptEnabled: data.auto_adapt_enabled,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  private transformWeek(data: any): PlanWeek {
    return {
      id: data.id,
      planId: data.plan_id,
      weekNumber: data.week_number,
      startDate: data.start_date,
      endDate: data.end_date,
      phase: data.phase,
      isCutback: data.is_cutback,
      targetVolumeKm: data.target_volume_km,
      actualVolumeKm: data.actual_volume_km,
      intensityFocus: data.intensity_focus,
      notes: data.notes,
      createdAt: data.created_at,
    };
  }

  private transformDay(data: any): PlanDay {
    return {
      id: data.id,
      planId: data.plan_id,
      weekId: data.week_id,
      date: data.date,
      dayOfWeek: data.day_of_week,
      workoutType: data.workout_type,
      title: data.title,
      description: data.description,
      purpose: data.purpose,
      targetDistanceKm: data.target_distance_km,
      targetDurationMin: data.target_duration_min,
      warmupMin: data.warmup_min,
      cooldownMin: data.cooldown_min,
      targetMetric: data.target_metric,
      targetZones: data.target_zones,
      structuredSteps: data.structured_steps,
      exportStatus: data.export_status,
      status: data.status,
      completedActivityId: data.completed_activity_id,
      notes: data.notes,
      safetyWarnings: data.safety_warnings,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }
}

export const planGeneratorService = new PlanGeneratorService();
