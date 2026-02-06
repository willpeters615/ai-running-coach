import { Router } from 'express';
import { body } from 'express-validator';
import { authenticate, AuthenticatedRequest, requirePro } from '../middleware/auth.js';
import { asyncHandler, validateRequest } from '../middleware/errorHandler.js';
import { aiService } from '../ai/index.js';
import { TrainingLoadCalculator } from '@ai-running-coach/training-logic';

const router = Router();

router.use(authenticate);

// Chat with AI coach
router.post(
  '/chat',
  [
    body('message').isString().notEmpty(),
    body('history').optional().isArray(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { message, history = [] } = req.body;

    // Get user context
    const { data: plan } = await supabase
      .from('plans')
      .select('*, plan_weeks(*)')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single();

    const today = new Date().toISOString().split('T')[0];

    const { data: todaysWorkout } = await supabase
      .from('plan_days')
      .select('*')
      .eq('plan_id', plan?.id)
      .eq('date', today)
      .single();

    // Get recent activities
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const { data: recentDays } = await supabase
      .from('plan_days')
      .select('date, workout_type, status')
      .eq('plan_id', plan?.id)
      .gte('date', sevenDaysAgo.toISOString().split('T')[0])
      .lte('date', today)
      .order('date', { ascending: false });

    // Get recent check-ins for fatigue score
    const { data: checkIns } = await supabase
      .from('check_ins')
      .select('*')
      .eq('user_id', user.id)
      .gte('date', sevenDaysAgo.toISOString().split('T')[0])
      .order('date', { ascending: false });

    // Calculate fatigue score
    let fatigueScore = 30; // Default moderate
    if (checkIns && checkIns.length >= 3) {
      const avgSoreness = checkIns.reduce((sum: number, c: any) => sum + (c.soreness || 2), 0) / checkIns.length;
      const avgEnergy = checkIns.reduce((sum: number, c: any) => sum + (c.energy_level || 3), 0) / checkIns.length;
      fatigueScore = Math.round((avgSoreness * 12) + ((5 - avgEnergy) * 8));
    }

    // Build context
    const currentWeek = plan?.plan_weeks?.find((w: any) => {
      const weekStart = new Date(w.start_date);
      const weekEnd = new Date(w.end_date);
      const now = new Date();
      return now >= weekStart && now <= weekEnd;
    });

    const userContext = {
      currentPlan: plan ? {
        goalDistance: plan.goal_distance,
        goalDate: plan.goal_date,
        currentWeek: currentWeek?.week_number || 1,
        phase: currentWeek?.phase || 'base',
      } : null,
      recentWorkouts: recentDays?.map((d: any) => ({
        date: d.date,
        type: d.workout_type,
        completed: d.status === 'completed',
      })) || [],
      todaysWorkout: todaysWorkout ? {
        id: todaysWorkout.id,
        planId: todaysWorkout.plan_id,
        weekId: todaysWorkout.week_id,
        date: todaysWorkout.date,
        dayOfWeek: todaysWorkout.day_of_week,
        workoutType: todaysWorkout.workout_type,
        title: todaysWorkout.title,
        description: todaysWorkout.description,
        purpose: todaysWorkout.purpose,
        targetDistanceKm: todaysWorkout.target_distance_km,
        targetDurationMin: todaysWorkout.target_duration_min,
        warmupMin: todaysWorkout.warmup_min,
        cooldownMin: todaysWorkout.cooldown_min,
        targetMetric: todaysWorkout.target_metric,
        targetZones: todaysWorkout.target_zones,
        structuredSteps: todaysWorkout.structured_steps,
        exportStatus: todaysWorkout.export_status,
        status: todaysWorkout.status,
        completedActivityId: todaysWorkout.completed_activity_id,
        notes: todaysWorkout.notes,
        safetyWarnings: todaysWorkout.safety_warnings,
        createdAt: todaysWorkout.created_at,
        updatedAt: todaysWorkout.updated_at,
      } : null,
      fatigueScore,
    };

    // Build messages
    const messages = [
      ...history.map((h: any) => ({
        role: h.role as 'user' | 'assistant',
        content: h.content,
      })),
      { role: 'user' as const, content: message },
    ];

    // Get AI response
    const response = await aiService.chat({
      messages,
      userContext,
    });

    // Check if the user is asking for plan modifications
    const modificationKeywords = ['tired', 'adjust', 'reduce', 'change', 'modify', 'swap', 'shift', 'feeling'];
    const isRequestingModification = modificationKeywords.some(keyword =>
      message.toLowerCase().includes(keyword)
    );

    // If user wants modifications and fatigue is high, create an adaptation
    let adaptationData = null;
    if (isRequestingModification && (fatigueScore > 50 || message.toLowerCase().includes('tired'))) {
      try {
        // Create adaptation
        const { data: adaptation } = await supabase
          .from('adaptations')
          .insert({
            plan_id: plan?.id,
            triggered_by: 'user_request',
            input_data: {
              athlete: {
                experienceLevel: plan?.experience_level || 'intermediate',
                baselineWeeklyKm: plan?.starting_weekly_km || 30,
              },
              weekSummary: {
                plannedKm: 0,
                completedKm: 0,
                workoutOutcomes: [],
                checkIns: {
                  avgSleep: 'good',
                  avgSoreness: checkIns?.[0]?.soreness || 2,
                  avgEnergy: checkIns?.[0]?.energy_level || 3,
                },
              },
              recentTrends: {
                volumeTrend: 'stable',
                fatigueScore,
                complianceRate: 0.8,
              },
              upcomingWeek: [],
            },
            actions: [
              {
                operation: 'reduce_volume',
                percent: 15,
                reason: 'User reporting fatigue',
              },
            ],
            rationale: `Based on your recent feedback and fatigue level (${fatigueScore}/100), I recommend reducing your training load by 15% this week to help with recovery.`,
            status: 'pending',
          })
          .select()
          .single();

        if (adaptation) {
          adaptationData = {
            id: adaptation.id,
            actions: [
              {
                type: 'apply_adaptation',
                label: 'Apply Suggested Changes',
                description: `Reduce volume by 15%`,
                adaptationId: adaptation.id,
                data: adaptation.actions,
              },
            ],
          };
        }
      } catch (error) {
        console.error('Failed to create adaptation:', error);
      }
    }

    // Include adaptation actions if available
    const finalResponse = adaptationData
      ? { ...response, actions: adaptationData.actions }
      : response;

    res.json({
      success: true,
      data: finalResponse,
    });
  })
);

// Get quick actions
router.get(
  '/quick-actions',
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;

    // Get context for relevant actions
    const { data: plan } = await supabase
      .from('plans')
      .select('id, goal_distance')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single();

    const today = new Date().toISOString().split('T')[0];

    const { data: todaysWorkout } = await supabase
      .from('plan_days')
      .select('id, workout_type, title')
      .eq('plan_id', plan?.id)
      .eq('date', today)
      .single();

    const actions = [];

    if (todaysWorkout && todaysWorkout.workout_type !== 'rest') {
      actions.push({
        id: 'skip_today',
        label: 'Skip today\'s workout',
        description: 'Mark as skipped and get recovery advice',
        icon: 'skip',
      });

      actions.push({
        id: 'modify_today',
        label: 'Modify today\'s workout',
        description: 'Adjust distance or intensity',
        icon: 'edit',
      });
    }

    actions.push({
      id: 'feeling_tired',
      label: 'I\'m feeling tired',
      description: 'Get advice on managing fatigue',
      icon: 'tired',
    });

    actions.push({
      id: 'race_ready',
      label: 'Am I race ready?',
      description: 'Assess your fitness for your goal',
      icon: 'trophy',
    });

    actions.push({
      id: 'adjust_plan',
      label: 'Adjust my plan',
      description: 'Request changes to upcoming workouts',
      icon: 'calendar',
    });

    res.json({
      success: true,
      data: actions,
    });
  })
);

export { router as coachRouter };
