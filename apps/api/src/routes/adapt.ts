import { Router } from 'express';
import { body } from 'express-validator';
import { authenticate, AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, AppError, validateRequest } from '../middleware/errorHandler.js';
import { RulesEngine } from '@ai-running-coach/training-logic';
import { aiService } from '../ai/index.js';
import { calculateFatigueScore } from '@ai-running-coach/shared-types';
import type { Adaptation, AdaptationAction, AdaptationInput } from '@ai-running-coach/shared-types';

const router = Router();
const rulesEngine = new RulesEngine();

router.use(authenticate);

// Get current adaptation status
router.get(
  '/status',
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;

    // Get active plan
    const { data: plan } = await supabase
      .from('plans')
      .select('id, goal_distance, questionnaire_data')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single();

    if (!plan) {
      return res.json({
        success: true,
        data: { needsAdaptation: false, reason: null },
      });
    }

    // Get recent check-ins (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const { data: checkIns } = await supabase
      .from('check_ins')
      .select('*')
      .eq('user_id', user.id)
      .gte('date', sevenDaysAgo.toISOString().split('T')[0])
      .order('date', { ascending: false });

    // Check for injury risk
    const injuryCheck = rulesEngine.checkInjuryRisk(
      (checkIns || []).map((c: any) => ({
        soreness: c.soreness || 2,
        date: c.date,
      }))
    );

    // Calculate fatigue score
    let fatigueScore = 30;
    let avgSoreness = 2;
    let avgEnergy = 3;
    let avgSleep = 'good';

    if (checkIns && checkIns.length >= 3) {
      avgSoreness = checkIns.reduce((sum: number, c: any) => sum + (c.soreness || 2), 0) / checkIns.length;
      avgEnergy = checkIns.reduce((sum: number, c: any) => sum + (c.energy_level || 3), 0) / checkIns.length;

      // Get most common sleep quality
      const sleepCounts: Record<string, number> = {};
      checkIns.forEach((c: any) => {
        const quality = c.sleep_quality || 'good';
        sleepCounts[quality] = (sleepCounts[quality] || 0) + 1;
      });
      avgSleep = Object.entries(sleepCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'good';

      // Calculate compliance rate from plan days
      const { data: planDays } = await supabase
        .from('plan_days')
        .select('status, target_distance_km')
        .eq('plan_id', plan.id)
        .gte('date', sevenDaysAgo.toISOString().split('T')[0])
        .lte('date', new Date().toISOString().split('T')[0]);

      const completedDays = planDays?.filter((d: any) => d.status === 'completed').length || 0;
      const totalDays = planDays?.filter((d: any) => d.target_distance_km).length || 1;
      const complianceRate = completedDays / totalDays;

      fatigueScore = calculateFatigueScore(avgSoreness, avgEnergy, avgSleep, complianceRate);
    }

    // Determine if adaptation is needed
    const needsAdaptation = injuryCheck.atRisk || fatigueScore > 60;
    const reason = injuryCheck.atRisk
      ? injuryCheck.message
      : fatigueScore > 60
      ? 'High fatigue detected. Consider reducing training load.'
      : null;

    res.json({
      success: true,
      data: {
        needsAdaptation,
        reason,
        fatigueScore,
        avgSoreness,
        avgEnergy,
        avgSleep,
        checkInCount: checkIns?.length || 0,
      },
    });
  })
);

// Request plan adaptation
router.post(
  '/request',
  [
    body('reason').optional().isString(),
    body('forceRecalculate').optional().isBoolean(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { reason, forceRecalculate } = req.body;

    // Get active plan with questionnaire
    const { data: plan } = await supabase
      .from('plans')
      .select('*, plan_weeks(*)')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single();

    if (!plan) {
      throw new AppError(404, 'NO_PLAN', 'No active plan found');
    }

    // Get recent check-ins
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const { data: checkIns } = await supabase
      .from('check_ins')
      .select('*')
      .eq('user_id', user.id)
      .gte('date', sevenDaysAgo.toISOString().split('T')[0])
      .order('date', { ascending: false });

    // Get upcoming week's plan
    const today = new Date();
    const nextWeekEnd = new Date(today);
    nextWeekEnd.setDate(nextWeekEnd.getDate() + 7);

    const { data: upcomingDays } = await supabase
      .from('plan_days')
      .select('*')
      .eq('plan_id', plan.id)
      .gte('date', today.toISOString().split('T')[0])
      .lte('date', nextWeekEnd.toISOString().split('T')[0])
      .order('date');

    // Build adaptation input
    const avgSoreness = checkIns?.length
      ? checkIns.reduce((sum: number, c: any) => sum + (c.soreness || 2), 0) / checkIns.length
      : 2;
    const avgEnergy = checkIns?.length
      ? checkIns.reduce((sum: number, c: any) => sum + (c.energy_level || 3), 0) / checkIns.length
      : 3;

    const adaptationInput: AdaptationInput = {
      athlete: {
        experienceLevel: plan.questionnaire_data?.experienceLevel || 'intermediate',
        baselineWeeklyKm: plan.questionnaire_data?.currentWeeklyKm || 30,
      },
      weekSummary: {
        plannedKm: upcomingDays?.reduce((sum: number, d: any) => sum + (d.target_distance_km || 0), 0) || 0,
        completedKm: 0,
        workoutOutcomes: [],
        checkIns: {
          avgSleep: 'good',
          avgSoreness,
          avgEnergy,
        },
      },
      recentTrends: {
        volumeTrend: 'stable',
        fatigueScore: Math.round(avgSoreness * 12 + (5 - avgEnergy) * 8),
        complianceRate: 0.8,
      },
      upcomingWeek: upcomingDays || [],
    };

    // Determine adaptation actions based on fatigue
    const actions: AdaptationAction[] = [];
    let rationale = '';

    if (avgSoreness >= 3.5 || avgEnergy <= 2) {
      // High fatigue - recommend reducing volume
      actions.push({
        operation: 'reduce_volume',
        percent: 20,
        reason: 'High fatigue detected from check-ins',
      });

      // Find hard workouts and consider swapping for easy
      const hardDays = upcomingDays?.filter((d: any) =>
        d.workout_type === 'workout' || d.workout_type === 'long_run'
      );

      if (hardDays && hardDays.length > 2) {
        actions.push({
          operation: 'swap',
          date: hardDays[0].date,
          from: hardDays[0].workout_type,
          to: 'easy',
          reason: 'Converting quality workout to easy recovery run',
        });
      }

      rationale = `Based on your recent check-ins showing elevated soreness (${avgSoreness.toFixed(1)}/5) and lower energy (${avgEnergy.toFixed(1)}/5), I recommend reducing your training load this week. This will help prevent overtraining and reduce injury risk.`;
    } else if (avgSoreness <= 1.5 && avgEnergy >= 4) {
      // Fresh and ready - could increase slightly
      rationale = `You're feeling fresh and energetic! Your current plan is appropriate, but if you're feeling good during workouts, you could add 5-10% more distance to your easy runs.`;
    } else {
      rationale = `Your fatigue levels look normal. Continuing with the current plan is recommended. Keep logging your check-ins so I can continue monitoring your recovery.`;
    }

    // Save adaptation suggestion to database
    const { data: adaptation, error } = await supabase
      .from('adaptations')
      .insert({
        plan_id: plan.id,
        triggered_by: reason ? 'user_request' : 'auto',
        input_data: adaptationInput,
        actions,
        rationale,
        status: 'pending',
      })
      .select()
      .single();

    if (error) {
      console.error('Error saving adaptation:', error);
      // Still return the suggestion even if save fails
    }

    res.json({
      success: true,
      data: {
        id: adaptation?.id,
        actions,
        rationale,
        status: 'pending',
      },
    });
  })
);

// Apply adaptation
router.post(
  '/:id/apply',
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { id } = req.params;

    // Get the adaptation
    const { data: adaptation } = await supabase
      .from('adaptations')
      .select('*, plans!inner(user_id)')
      .eq('id', id)
      .single();

    if (!adaptation || adaptation.plans.user_id !== user.id) {
      throw new AppError(404, 'NOT_FOUND', 'Adaptation not found');
    }

    if (adaptation.status !== 'pending') {
      throw new AppError(400, 'INVALID_STATUS', 'Adaptation has already been processed');
    }

    // Apply the actions
    const actions = adaptation.actions as AdaptationAction[];
    const today = new Date();
    const nextWeekEnd = new Date(today);
    nextWeekEnd.setDate(nextWeekEnd.getDate() + 7);

    for (const action of actions) {
      switch (action.operation) {
        case 'reduce_volume':
          // Reduce all distances by the specified percent
          const { error: reduceError } = await supabase.rpc('reduce_plan_volume', {
            p_plan_id: adaptation.plan_id,
            p_start_date: today.toISOString().split('T')[0],
            p_end_date: nextWeekEnd.toISOString().split('T')[0],
            p_percent: action.percent || 20,
          });
          break;

        case 'swap':
          if (action.date) {
            await supabase
              .from('plan_days')
              .update({
                workout_type: action.to,
                title: action.to === 'easy' ? 'Easy Recovery Run' : action.to,
                description: `Adjusted from ${action.from}: ${action.reason}`,
              })
              .eq('plan_id', adaptation.plan_id)
              .eq('date', action.date);
          }
          break;

        case 'insert_rest':
          if (action.date) {
            await supabase
              .from('plan_days')
              .update({
                workout_type: 'rest',
                title: 'Rest Day',
                target_distance_km: null,
                description: `Added rest day: ${action.reason}`,
              })
              .eq('plan_id', adaptation.plan_id)
              .eq('date', action.date);
          }
          break;
      }
    }

    // Update adaptation status
    await supabase
      .from('adaptations')
      .update({
        status: 'applied',
        approved_at: new Date().toISOString(),
      })
      .eq('id', id);

    res.json({
      success: true,
      message: 'Adaptation applied successfully',
    });
  })
);

// Reject adaptation
router.post(
  '/:id/reject',
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { id } = req.params;

    // Get the adaptation
    const { data: adaptation } = await supabase
      .from('adaptations')
      .select('*, plans!inner(user_id)')
      .eq('id', id)
      .single();

    if (!adaptation || adaptation.plans.user_id !== user.id) {
      throw new AppError(404, 'NOT_FOUND', 'Adaptation not found');
    }

    // Update adaptation status
    await supabase
      .from('adaptations')
      .update({ status: 'rejected' })
      .eq('id', id);

    res.json({
      success: true,
      message: 'Adaptation rejected',
    });
  })
);

export { router as adaptRouter };
