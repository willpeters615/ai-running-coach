import { Router } from 'express';
import { query } from 'express-validator';
import { authenticate, AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, validateRequest } from '../middleware/errorHandler.js';
import { VDOTCalculator, TrainingLoadCalculator } from '@ai-running-coach/training-logic';

const router = Router();

router.use(authenticate);

const vdotCalculator = new VDOTCalculator();
const loadCalculator = new TrainingLoadCalculator();

// Volume analytics
router.get(
  '/volume',
  [query('range').optional().isIn(['week', 'month', 'plan'])],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const range = (req.query.range as string) || 'month';

    // Use active plan as the analytics scope (Beta behavior)
    const { data: plan } = await supabase
      .from('plans')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single();

    if (!plan) {
      return res.json({
        success: true,
        data: {
          period: range,
          data: [],
          totals: { plannedKm: 0, actualKm: 0, overallCompliance: 0 },
        },
      });
    }

    // Calculate date range
    const endDate = new Date();
    const startDate = new Date();

    switch (range) {
      case 'week':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case 'month':
        startDate.setDate(startDate.getDate() - 30);
        break;
      case 'plan':
        startDate.setDate(startDate.getDate() - 90);
        break;
    }

    // Get plan days with activities
    const { data: days } = await supabase
      .from('plan_days')
      .select(`
        date,
        target_distance_km,
        status,
        activities(distance_meters)
      `)
      .eq('plan_id', plan.id)
      .gte('date', startDate.toISOString().split('T')[0])
      .lte('date', endDate.toISOString().split('T')[0])
      .order('date');

    // Group by week
    const weeklyData: Record<string, { planned: number; actual: number }> = {};

    days?.forEach((day: any) => {
      const weekStart = getWeekStart(new Date(day.date));
      const weekKey = weekStart.toISOString().split('T')[0];

      if (!weeklyData[weekKey]) {
        weeklyData[weekKey] = { planned: 0, actual: 0 };
      }

      weeklyData[weekKey].planned += day.target_distance_km || 0;

      if (day.activities && day.activities.length > 0) {
        weeklyData[weekKey].actual += (day.activities[0].distance_meters || 0) / 1000;
      }
    });

    let longestRunKm = 0;
    const data = Object.entries(weeklyData).map(([date, { planned, actual }]) => ({
      date,
      plannedKm: Math.round(planned * 10) / 10,
      actualKm: Math.round(actual * 10) / 10,
      compliance: planned > 0 ? Math.round((actual / planned) * 100) : 0,
    }));

    days?.forEach((day: any) => {
      const dayActual = day.activities?.[0]?.distance_meters
        ? day.activities[0].distance_meters / 1000
        : 0;
      if (dayActual > longestRunKm) longestRunKm = dayActual;
    });

    const totals = data.reduce(
      (acc, week) => ({
        plannedKm: acc.plannedKm + week.plannedKm,
        actualKm: acc.actualKm + week.actualKm,
      }),
      { plannedKm: 0, actualKm: 0 }
    );

    res.json({
      success: true,
      data: {
        period: range,
        data,
        totals: {
          ...totals,
          overallCompliance: totals.plannedKm > 0
            ? Math.round((totals.actualKm / totals.plannedKm) * 100)
            : 0,
        },
        longestRunKm: Math.round(longestRunKm * 10) / 10,
      },
    });
  })
);

// Compliance analytics
router.get(
  '/compliance',
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;

    // Get active plan
    const { data: plan } = await supabase
      .from('plans')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single();

    if (!plan) {
      return res.json({
        success: true,
        data: null,
      });
    }

    // Get all plan days up to today
    const today = new Date().toISOString().split('T')[0];

    const { data: days } = await supabase
      .from('plan_days')
      .select('workout_type, status')
      .eq('plan_id', plan.id)
      .lte('date', today);

    const nonRestDays = (days || []).filter((d: any) => d.workout_type !== 'rest');
    const stats = {
      workoutsPlanned: nonRestDays.length || 0,
      workoutsCompleted: 0,
      workoutsSkipped: 0,
      workoutsModified: 0,
      byType: {} as Record<string, { planned: number; completed: number; rate: number }>,
    };

    nonRestDays.forEach((day: any) => {
      // Overall stats
      if (day.status === 'completed') stats.workoutsCompleted++;
      if (day.status === 'skipped') stats.workoutsSkipped++;
      if (day.status === 'modified') stats.workoutsModified++;

      // By type
      if (!stats.byType[day.workout_type]) {
        stats.byType[day.workout_type] = { planned: 0, completed: 0, rate: 0 };
      }
      stats.byType[day.workout_type].planned++;
      if (day.status === 'completed') {
        stats.byType[day.workout_type].completed++;
      }
    });

    // Calculate rates
    Object.keys(stats.byType).forEach(type => {
      const { planned, completed } = stats.byType[type];
      stats.byType[type].rate = planned > 0 ? Math.round((completed / planned) * 100) : 0;
    });

    res.json({
      success: true,
      data: {
        ...stats,
        complianceRate: stats.workoutsPlanned > 0
          ? Math.round((stats.workoutsCompleted / stats.workoutsPlanned) * 100)
          : 0,
      },
    });
  })
);

// Fitness analytics (VDOT, predictions)
router.get(
  '/fitness',
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;

    // Get recent race results or time trials
    const { data: activities } = await supabase
      .from('activities')
      .select('*')
      .eq('user_id', user.id)
      .in('activity_type', ['race', 'time_trial'])
      .order('started_at', { ascending: false })
      .limit(5);

    let currentVDOT = null;
    let predictedTimes = null;
    const vdotHistory: Array<{ date: string; vdot: number; source: string }> = [];

    if (activities && activities.length > 0) {
      // Calculate VDOT from most recent race
      const recent = activities[0];
      if (recent.distance_meters && recent.duration_seconds) {
        currentVDOT = vdotCalculator.calculateVDOT(
          recent.distance_meters / 1000,
          recent.duration_seconds
        );
        predictedTimes = vdotCalculator.predictRaceTimes(currentVDOT);

        // Build history
        activities.forEach((a: any) => {
          if (a.distance_meters && a.duration_seconds) {
            vdotHistory.push({
              date: a.started_at.split('T')[0],
              vdot: vdotCalculator.calculateVDOT(a.distance_meters / 1000, a.duration_seconds),
              source: a.name || 'Activity',
            });
          }
        });
      }
    }

    // Calculate training load
    const { data: recentActivities } = await supabase
      .from('activities')
      .select('*')
      .eq('user_id', user.id)
      .gte('started_at', new Date(Date.now() - 28 * 24 * 60 * 60 * 1000).toISOString())
      .order('started_at', { ascending: false });

    const trainingLoad = recentActivities
      ? loadCalculator.calculateFromActivities(recentActivities)
      : { acute: 0, chronic: 0, ratio: 0, status: 'low' as const, weeklyTrend: 'stable' as const, recommendation: '' };

    res.json({
      success: true,
      data: {
        currentVDOT,
        vdotHistory,
        predictedTimes,
        trainingLoad: {
          acute: trainingLoad.acute,
          chronic: trainingLoad.chronic,
          ratio: trainingLoad.ratio,
          status: trainingLoad.status,
        },
      },
    });
  })
);

// Training paces
router.get(
  '/paces',
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;

    // Get user's current VDOT (from profile or calculate)
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    // Get recent activities to estimate VDOT
    const { data: activities } = await supabase
      .from('activities')
      .select('distance_meters, duration_seconds, activity_type')
      .eq('user_id', user.id)
      .order('started_at', { ascending: false })
      .limit(10);

    let vdot = 45; // Default

    // Try to find a race or hard effort to calculate VDOT
    const raceActivity = activities?.find((a: any) =>
      a.activity_type === 'race' && a.distance_meters && a.duration_seconds
    );

    if (raceActivity) {
      vdot = vdotCalculator.calculateVDOT(
        raceActivity.distance_meters / 1000,
        raceActivity.duration_seconds
      );
    }

    const paces = vdotCalculator.getTrainingPaces(vdot);

    res.json({
      success: true,
      data: {
        vdot,
        paces,
        units: profile?.units || 'km',
      },
    });
  })
);

// Training Load (ACWR)
router.get(
  '/load',
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;

    // Get last 28 days of plan days with actual workout data
    const twentyEightDaysAgo = new Date();
    twentyEightDaysAgo.setDate(twentyEightDaysAgo.getDate() - 28);

    const { data: planDays } = await supabase
      .from('plan_days')
      .select('*, plans!inner(user_id)')
      .eq('plans.user_id', user.id)
      .eq('status', 'completed')
      .gte('date', twentyEightDaysAgo.toISOString().split('T')[0])
      .order('date', { ascending: false });

    if (!planDays || planDays.length === 0) {
      return res.json({
        success: true,
        data: {
          acute: 0,
          chronic: 0,
          ratio: 0,
          status: 'low',
          weeklyTrend: 'stable',
          recommendation: 'Complete some workouts to see your training load.',
        },
      });
    }

    // Transform to TrainingLoadData format
    const workouts = planDays.map((day: any) => ({
      date: day.date,
      distanceKm: day.actual_distance_km || day.target_distance_km || 0,
      durationMin: day.actual_duration_min || day.target_duration_min || 0,
      workoutType: day.workout_type,
      rpe: day.rpe,
    }));

    // Calculate ACWR
    const loadResult = loadCalculator.calculateACWR(workouts);

    res.json({
      success: true,
      data: loadResult,
    });
  })
);

function getWeekStart(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(d.setDate(diff));
}

export { router as analyticsRouter };
