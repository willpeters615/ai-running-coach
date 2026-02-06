import { Router } from 'express';
import { body, query, param } from 'express-validator';
import { authenticate, AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, AppError, validateRequest } from '../middleware/errorHandler.js';

const router = Router();

router.use(authenticate);

// List activities
router.get(
  '/',
  [
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('offset').optional().isInt({ min: 0 }),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { from, to, limit = '20', offset = '0' } = req.query as Record<string, string>;

    let queryBuilder = supabase
      .from('activities')
      .select('*, plan_days(id, date, title, workout_type)')
      .eq('user_id', user.id)
      .order('started_at', { ascending: false })
      .range(parseInt(offset), parseInt(offset) + parseInt(limit) - 1);

    if (from) queryBuilder = queryBuilder.gte('started_at', from);
    if (to) queryBuilder = queryBuilder.lte('started_at', to);

    const { data: activities, error, count } = await queryBuilder;

    if (error) throw error;

    res.json({
      success: true,
      data: activities,
      pagination: {
        limit: parseInt(limit),
        offset: parseInt(offset),
        total: count || 0,
      },
    });
  })
);

// Get single activity
router.get(
  '/:id',
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { id } = req.params;

    const { data: activity, error } = await supabase
      .from('activities')
      .select('*, plan_days(id, date, title, workout_type, target_distance_km)')
      .eq('id', id)
      .eq('user_id', user.id)
      .single();

    if (error || !activity) {
      throw new AppError(404, 'NOT_FOUND', 'Activity not found');
    }

    res.json({
      success: true,
      data: activity,
    });
  })
);

// Manual activity entry
router.post(
  '/',
  [
    body('name').isString().notEmpty(),
    body('startedAt').isISO8601(),
    body('durationSeconds').isInt({ min: 0 }),
    body('distanceMeters').isFloat({ min: 0 }),
    body('planDayId').optional().isUUID(),
    body('avgHeartRate').optional().isInt({ min: 30, max: 250 }),
    body('maxHeartRate').optional().isInt({ min: 30, max: 250 }),
    body('notes').optional().isString(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const activityData = req.body;

    const { data: activity, error } = await supabase
      .from('activities')
      .insert({
        user_id: user.id,
        source: 'manual',
        plan_day_id: activityData.planDayId,
        name: activityData.name,
        started_at: activityData.startedAt,
        duration_seconds: activityData.durationSeconds,
        distance_meters: activityData.distanceMeters,
        avg_heart_rate: activityData.avgHeartRate,
        max_heart_rate: activityData.maxHeartRate,
        avg_pace_seconds_per_km: activityData.distanceMeters > 0
          ? (activityData.durationSeconds / (activityData.distanceMeters / 1000))
          : null,
      })
      .select()
      .single();

    if (error) throw error;

    // If linked to a plan day, mark it as completed
    if (activityData.planDayId) {
      await supabase
        .from('plan_days')
        .update({
          status: 'completed',
          completed_activity_id: activity.id,
          updated_at: new Date().toISOString(),
        })
        .eq('id', activityData.planDayId);

      // Update week's actual volume
      const { data: planDay } = await supabase
        .from('plan_days')
        .select('week_id')
        .eq('id', activityData.planDayId)
        .single();

      if (planDay?.week_id) {
        // Recalculate week volume
        const { data: weekActivities } = await supabase
          .from('plan_days')
          .select('activities(distance_meters)')
          .eq('week_id', planDay.week_id)
          .not('completed_activity_id', 'is', null);

        const totalVolume = weekActivities?.reduce((sum: number, day: any) => {
          return sum + (day.activities?.distance_meters || 0) / 1000;
        }, 0) || 0;

        await supabase
          .from('plan_weeks')
          .update({ actual_volume_km: totalVolume })
          .eq('id', planDay.week_id);
      }
    }

    res.status(201).json({
      success: true,
      data: activity,
    });
  })
);

// Link activity to plan day
router.post(
  '/:id/link',
  [
    param('id').isUUID(),
    body('planDayId').isUUID(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { id } = req.params;
    const { planDayId } = req.body;

    // Verify activity ownership
    const { data: activity, error: activityError } = await supabase
      .from('activities')
      .select('id')
      .eq('id', id)
      .eq('user_id', user.id)
      .single();

    if (!activity) {
      throw new AppError(404, 'NOT_FOUND', 'Activity not found');
    }

    // Update activity
    await supabase
      .from('activities')
      .update({ plan_day_id: planDayId })
      .eq('id', id);

    // Mark plan day as completed
    await supabase
      .from('plan_days')
      .update({
        status: 'completed',
        completed_activity_id: id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', planDayId);

    res.json({
      success: true,
      message: 'Activity linked to plan day',
    });
  })
);

export { router as activitiesRouter };
