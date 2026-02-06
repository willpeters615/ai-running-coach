import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { authenticate, AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, AppError, validateRequest } from '../middleware/errorHandler.js';
import { planGeneratorService } from '../services/planGenerator.js';

const router = Router();

// Transform snake_case database fields to camelCase for frontend
function transformPlan(dbPlan: any) {
  if (!dbPlan) return null;
  const plan: any = {
    id: dbPlan.id,
    userId: dbPlan.user_id,
    name: dbPlan.name,
    goalDistance: dbPlan.goal_distance,
    goalDate: dbPlan.goal_date,
    goalTimeSeconds: dbPlan.goal_time_seconds,
    startingWeeklyKm: dbPlan.starting_weekly_km,
    targetWeeklyKm: dbPlan.target_weekly_km,
    experienceLevel: dbPlan.experience_level,
    workoutsPerWeek: dbPlan.workouts_per_week,
    questionnaireData: dbPlan.questionnaire_data,
    status: dbPlan.status,
    autoAdaptEnabled: dbPlan.auto_adapt_enabled,
    createdAt: dbPlan.created_at,
    updatedAt: dbPlan.updated_at,
  };

  // Include related data if available
  if (dbPlan.plan_days) {
    plan.days = dbPlan.plan_days.map(transformPlanDay).filter(Boolean);
  }
  if (dbPlan.plan_weeks) {
    plan.weeks = dbPlan.plan_weeks.map(transformPlanWeek).filter(Boolean);
  }

  return plan;
}

function transformPlanDay(dbDay: any) {
  if (!dbDay) return null;
  return {
    id: dbDay.id,
    planId: dbDay.plan_id,
    weekId: dbDay.week_id,
    date: dbDay.date,
    dayOfWeek: dbDay.day_of_week,
    workoutType: dbDay.workout_type,
    title: dbDay.title,
    description: dbDay.description,
    purpose: dbDay.purpose,
    targetDistanceKm: dbDay.target_distance_km,
    targetDurationMin: dbDay.target_duration_min,
    warmupMin: dbDay.warmup_min,
    cooldownMin: dbDay.cooldown_min,
    targetMetric: dbDay.target_metric,
    targetZones: dbDay.target_zones,
    structuredSteps: dbDay.structured_steps,
    exportStatus: dbDay.export_status,
    status: dbDay.status,
    completedActivityId: dbDay.completed_activity_id,
    actualDistanceKm: dbDay.actual_distance_km,
    actualDurationMin: dbDay.actual_duration_min,
    completedAt: dbDay.completed_at,
    rpe: dbDay.rpe,
    notes: dbDay.notes,
    safetyWarnings: dbDay.safety_warnings || [],
    createdAt: dbDay.created_at,
    updatedAt: dbDay.updated_at,
  };
}

function transformPlanWeek(dbWeek: any) {
  if (!dbWeek) return null;
  return {
    id: dbWeek.id,
    planId: dbWeek.plan_id,
    weekNumber: dbWeek.week_number,
    startDate: dbWeek.start_date,
    endDate: dbWeek.end_date,
    totalDistanceKm: dbWeek.total_distance_km,
    phase: dbWeek.phase,
    focus: dbWeek.focus,
    createdAt: dbWeek.created_at,
    updatedAt: dbWeek.updated_at,
  };
}

// All routes require authentication
router.use(authenticate);

// Create a new plan
router.post(
  '/',
  [
    body('questionnaire').isObject().withMessage('Questionnaire data is required'),
    body('questionnaire.goalDistance').isIn(['5k', '10k', 'half', 'marathon', 'ultra']),
    body('questionnaire.goalDate').isISO8601(),
    body('questionnaire.currentWeeklyKm').isFloat({ min: 0 }),
    body('questionnaire.longestLongRunKm').isFloat({ min: 0 }),
    body('questionnaire.experienceLevel').isIn(['beginner', 'intermediate', 'advanced']),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { questionnaire } = req.body;

    // Check if user already has an active plan
    const { data: existingPlan } = await supabase
      .from('plans')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single();

    if (existingPlan) {
      throw new AppError(400, 'PLAN_EXISTS', 'You already have an active plan. Archive it first to create a new one.');
    }

    const plan = await planGeneratorService.generatePlan(user.id, questionnaire);

    res.status(201).json({
      success: true,
      data: plan,
    });
  })
);

// List user's plans
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;

    const { data: plans, error } = await supabase
      .from('plans')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    res.json({
      success: true,
      data: (plans || []).map(transformPlan),
    });
  })
);

// Get plan by ID
router.get(
  '/:id',
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { id } = req.params;

    const { data: plan, error } = await supabase
      .from('plans')
      .select('*, plan_weeks(*), plan_days(*)')
      .eq('id', id)
      .eq('user_id', user.id)
      .single();

    if (error || !plan) {
      throw new AppError(404, 'NOT_FOUND', 'Plan not found');
    }

    res.json({
      success: true,
      data: transformPlan(plan),
    });
  })
);

// Get plan days for a date range
router.get(
  '/:id/days',
  [
    param('id').isUUID(),
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { id } = req.params;
    const { from, to } = req.query as { from?: string; to?: string };

    let queryBuilder = supabase
      .from('plan_days')
      .select('*')
      .eq('plan_id', id)
      .order('date', { ascending: true });

    if (from) {
      queryBuilder = queryBuilder.gte('date', from);
    }
    if (to) {
      queryBuilder = queryBuilder.lte('date', to);
    }

    const { data: days, error } = await queryBuilder;

    if (error) throw error;

    res.json({
      success: true,
      data: (days || []).map(transformPlanDay),
    });
  })
);

// Update plan settings
router.patch(
  '/:id',
  [
    param('id').isUUID(),
    body('autoAdaptEnabled').optional().isBoolean(),
    body('status').optional().isIn(['active', 'completed', 'archived']),
    body('questionnaireData').optional().isObject(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { id } = req.params;
    const updates = req.body;

    // Convert camelCase to snake_case
    const dbUpdates: Record<string, any> = {};
    if (updates.autoAdaptEnabled !== undefined) {
      dbUpdates.auto_adapt_enabled = updates.autoAdaptEnabled;
    }
    if (updates.status !== undefined) {
      dbUpdates.status = updates.status;
    }
    if (updates.questionnaireData !== undefined) {
      dbUpdates.questionnaire_data = updates.questionnaireData;
    }
    dbUpdates.updated_at = new Date().toISOString();

    const { data: plan, error } = await supabase
      .from('plans')
      .update(dbUpdates)
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single();

    if (error || !plan) {
      throw new AppError(404, 'NOT_FOUND', 'Plan not found');
    }

    res.json({
      success: true,
      data: transformPlan(plan),
    });
  })
);

// Update a specific day
router.patch(
  '/:id/days/:dayId',
  [
    param('id').isUUID(),
    param('dayId').isUUID(),
    body('title').optional().isString(),
    body('description').optional().isString(),
    body('targetDistanceKm').optional().isFloat({ min: 0 }),
    body('actualDistanceKm').optional().isFloat({ min: 0 }),
    body('actualDurationMin').optional().isInt({ min: 0 }),
    body('completedAt').optional().isISO8601(),
    body('rpe').optional().isInt({ min: 1, max: 10 }),
    body('notes').optional().isString(),
    body('status').optional().isIn(['scheduled', 'completed', 'skipped', 'modified']),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { id, dayId } = req.params;
    const updates = req.body;

    // Verify plan ownership
    const { data: plan } = await supabase
      .from('plans')
      .select('id')
      .eq('id', id)
      .eq('user_id', user.id)
      .single();

    if (!plan) {
      throw new AppError(404, 'NOT_FOUND', 'Plan not found');
    }

    // Convert camelCase to snake_case
    const dbUpdates: Record<string, any> = {};
    if (updates.title) dbUpdates.title = updates.title;
    if (updates.description !== undefined) dbUpdates.description = updates.description;
    if (updates.targetDistanceKm !== undefined) dbUpdates.target_distance_km = updates.targetDistanceKm;
    if (updates.actualDistanceKm !== undefined) dbUpdates.actual_distance_km = updates.actualDistanceKm;
    if (updates.actualDurationMin !== undefined) dbUpdates.actual_duration_min = updates.actualDurationMin;
    if (updates.completedAt !== undefined) dbUpdates.completed_at = updates.completedAt;
    if (updates.rpe !== undefined) dbUpdates.rpe = updates.rpe;
    if (updates.notes !== undefined) dbUpdates.notes = updates.notes;
    if (updates.status) dbUpdates.status = updates.status;
    dbUpdates.updated_at = new Date().toISOString();

    const { data: day, error } = await supabase
      .from('plan_days')
      .update(dbUpdates)
      .eq('id', dayId)
      .eq('plan_id', id)
      .select()
      .single();

    if (error || !day) {
      throw new AppError(404, 'NOT_FOUND', 'Day not found');
    }

    res.json({
      success: true,
      data: transformPlanDay(day),
    });
  })
);

// Move a workout to a different day
router.post(
  '/:id/days/:dayId/move',
  [
    param('id').isUUID(),
    param('dayId').isUUID(),
    body('toDate').isISO8601(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { id, dayId } = req.params;
    const { toDate } = req.body;

    // Get the day being moved
    const { data: sourceDay, error: sourceError } = await supabase
      .from('plan_days')
      .select('*')
      .eq('id', dayId)
      .eq('plan_id', id)
      .single();

    if (sourceError || !sourceDay) {
      throw new AppError(404, 'NOT_FOUND', 'Day not found');
    }

    // Get the day at the target date
    const { data: targetDay } = await supabase
      .from('plan_days')
      .select('*')
      .eq('plan_id', id)
      .eq('date', toDate)
      .single();

    // Swap the workout content
    if (targetDay) {
      // Swap workouts between the two days
      await supabase.from('plan_days').update({
        workout_type: targetDay.workout_type,
        title: targetDay.title,
        description: targetDay.description,
        target_distance_km: targetDay.target_distance_km,
        structured_steps: targetDay.structured_steps,
        updated_at: new Date().toISOString(),
      }).eq('id', sourceDay.id);

      await supabase.from('plan_days').update({
        workout_type: sourceDay.workout_type,
        title: sourceDay.title,
        description: sourceDay.description,
        target_distance_km: sourceDay.target_distance_km,
        structured_steps: sourceDay.structured_steps,
        updated_at: new Date().toISOString(),
      }).eq('id', targetDay.id);
    } else {
      throw new AppError(400, 'INVALID_DATE', 'Target date not found in plan');
    }

    res.json({
      success: true,
      message: 'Workout moved successfully',
    });
  })
);

// Archive a plan
router.delete(
  '/:id',
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { id } = req.params;

    const { data: plan, error } = await supabase
      .from('plans')
      .update({ status: 'archived', updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single();

    if (error || !plan) {
      throw new AppError(404, 'NOT_FOUND', 'Plan not found');
    }

    res.json({
      success: true,
      message: 'Plan archived successfully',
    });
  })
);

// Export workout as text/ICS
router.get(
  '/days/:dayId/export-text',
  [param('dayId').isUUID()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { dayId } = req.params;

    // Get the day with plan ownership check and questionnaire data for units
    const { data: day, error } = await supabase
      .from('plan_days')
      .select('*, plans!inner(user_id, name, questionnaire_data)')
      .eq('id', dayId)
      .single();

    if (error || !day || day.plans.user_id !== user.id) {
      throw new AppError(404, 'NOT_FOUND', 'Workout not found');
    }

    // Get user's preferred units from plan questionnaire
    const userUnits = day.plans.questionnaire_data?.units || 'km';
    const kmToMi = 0.621371;

    // Format workout as readable text
    const formatDistance = (km: number) => {
      if (userUnits === 'mi') {
        return `${(km * kmToMi).toFixed(1)} mi`;
      }
      return `${km.toFixed(1)} km`;
    };
    const formatDuration = (min: number) => {
      if (min < 60) return `${min} min`;
      const h = Math.floor(min / 60);
      const m = min % 60;
      return m > 0 ? `${h}h ${m}m` : `${h}h`;
    };

    let text = `📅 ${day.date}\n`;
    text += `🏃 ${day.title}\n`;
    text += `━━━━━━━━━━━━━━━━━━━━━\n\n`;

    if (day.description) {
      text += `${day.description}\n\n`;
    }

    if (day.target_distance_km) {
      text += `📍 Distance: ${formatDistance(day.target_distance_km)}\n`;
    }
    if (day.target_duration_min) {
      text += `⏱️ Duration: ${formatDuration(day.target_duration_min)}\n`;
    }

    if (day.warmup_min || day.cooldown_min) {
      text += '\n🔄 Structure:\n';
      if (day.warmup_min) {
        text += `  • Warm-up: ${day.warmup_min} min easy\n`;
      }
      if (day.structured_steps && day.structured_steps.length > 0) {
        day.structured_steps.forEach((step: any) => {
          if (step.type === 'interval') {
            text += `  • ${step.reps}x ${step.work_min || step.workMin} min intervals (${step.recover_min || step.recoverMin} min recovery)\n`;
          } else if (step.type === 'tempo') {
            const tempoDistance = step.distance_km || step.distanceKm;
            const tempoDuration = step.duration_min || step.durationMin;
            const tempoValue = tempoDistance ? formatDistance(tempoDistance) : `${tempoDuration} min`;
            text += `  • Tempo: ${tempoValue} at ${step.intensity || 'threshold'}\n`;
          }
        });
      }
      if (day.cooldown_min) {
        text += `  • Cool-down: ${day.cooldown_min} min easy\n`;
      }
    }

    if (day.target_zones && day.target_zones.length > 0) {
      text += '\n🎯 Target Zones:\n';
      day.target_zones.forEach((zone: any) => {
        text += `  • ${zone.name}: ${zone.from}-${zone.to} ${zone.unit}\n`;
      });
    }

    if (day.notes) {
      text += `\n💡 Coach Notes:\n${day.notes}\n`;
    }

    text += `\n━━━━━━━━━━━━━━━━━━━━━\n`;
    text += `${day.plans.name} • AI Running Coach`;

    // Generate ICS format for calendar export
    const startDate = new Date(day.date);
    startDate.setHours(7, 0, 0); // Default 7 AM start
    const endDate = new Date(startDate);
    endDate.setMinutes(endDate.getMinutes() + (day.target_duration_min || 60));

    const formatICSDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

    const ics = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//AI Running Coach//EN
BEGIN:VEVENT
UID:${day.id}@airunningcoach.com
DTSTAMP:${formatICSDate(new Date())}
DTSTART:${formatICSDate(startDate)}
DTEND:${formatICSDate(endDate)}
SUMMARY:${day.title}
DESCRIPTION:${day.description?.replace(/\n/g, '\\n') || ''}${day.target_distance_km ? `\\nDistance: ${formatDistance(day.target_distance_km)}` : ''}
LOCATION:Running
STATUS:CONFIRMED
END:VEVENT
END:VCALENDAR`;

    res.json({
      success: true,
      data: { text, ics },
    });
  })
);

// Fetch a single plan day by id (for deep links / workout detail fallback)
router.get(
  '/days/:dayId',
  [param('dayId').isUUID()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { dayId } = req.params;

    const { data: day, error } = await supabase
      .from('plan_days')
      .select('*, plans!inner(user_id)')
      .eq('id', dayId)
      .single();

    if (error || !day || day.plans.user_id !== user.id) {
      throw new AppError(404, 'NOT_FOUND', 'Workout not found');
    }

    res.json({
      success: true,
      data: transformPlanDay(day),
    });
  })
);

export { router as plansRouter };
