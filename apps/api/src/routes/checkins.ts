import { Router } from 'express';
import { body, query } from 'express-validator';
import { authenticate, AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, AppError, validateRequest } from '../middleware/errorHandler.js';

const router = Router();

router.use(authenticate);

// Submit daily check-in
router.post(
  '/',
  [
    body('date').isISO8601(),
    body('rpe').optional().isInt({ min: 1, max: 10 }),
    body('sleepQuality').optional().isIn(['poor', 'fair', 'good', 'excellent']),
    body('sleepHours').optional().isFloat({ min: 0, max: 24 }),
    body('soreness').optional().isInt({ min: 1, max: 5 }),
    body('sorenessLocation').optional().isArray(),
    body('energyLevel').optional().isInt({ min: 1, max: 5 }),
    body('stressLevel').optional().isInt({ min: 1, max: 5 }),
    body('notes').optional().isString(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const checkInData = req.body;

    // Upsert check-in (one per day)
    const { data: checkIn, error } = await supabase
      .from('check_ins')
      .upsert({
        user_id: user.id,
        date: checkInData.date,
        rpe: checkInData.rpe,
        sleep_quality: checkInData.sleepQuality,
        sleep_hours: checkInData.sleepHours,
        soreness: checkInData.soreness,
        soreness_location: checkInData.sorenessLocation,
        energy_level: checkInData.energyLevel,
        stress_level: checkInData.stressLevel,
        notes: checkInData.notes,
      }, {
        onConflict: 'user_id,date',
      })
      .select()
      .single();

    if (error) throw error;

    res.status(201).json({
      success: true,
      data: checkIn,
    });
  })
);

// Get check-ins for date range
router.get(
  '/',
  [
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { from, to } = req.query as { from?: string; to?: string };

    let queryBuilder = supabase
      .from('check_ins')
      .select('*')
      .eq('user_id', user.id)
      .order('date', { ascending: false });

    if (from) queryBuilder = queryBuilder.gte('date', from);
    if (to) queryBuilder = queryBuilder.lte('date', to);

    const { data: checkIns, error } = await queryBuilder;

    if (error) throw error;

    res.json({
      success: true,
      data: checkIns,
    });
  })
);

// Get today's check-in
router.get(
  '/today',
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const today = new Date().toISOString().split('T')[0];

    const { data: checkIn } = await supabase
      .from('check_ins')
      .select('*')
      .eq('user_id', user.id)
      .eq('date', today)
      .single();

    res.json({
      success: true,
      data: checkIn || null,
    });
  })
);

// Get check-in streak
router.get(
  '/streak',
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;

    const { data: checkIns, error } = await supabase
      .from('check_ins')
      .select('date')
      .eq('user_id', user.id)
      .order('date', { ascending: false })
      .limit(365);

    if (error) throw error;

    let currentStreak = 0;
    let longestStreak = 0;
    let tempStreak = 0;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const checkInDates = new Set(checkIns.map((c: any) => c.date));

    // Calculate current streak
    for (let i = 0; i < 365; i++) {
      const checkDate = new Date(today);
      checkDate.setDate(checkDate.getDate() - i);
      const dateStr = checkDate.toISOString().split('T')[0];

      if (checkInDates.has(dateStr)) {
        if (i === 0 || currentStreak > 0) {
          currentStreak++;
        }
        tempStreak++;
        longestStreak = Math.max(longestStreak, tempStreak);
      } else {
        if (i === 0) {
          // Allow missing today
          continue;
        }
        if (currentStreak > 0 && tempStreak === currentStreak) {
          // End of current streak
          currentStreak = tempStreak;
        }
        tempStreak = 0;
      }
    }

    res.json({
      success: true,
      data: {
        currentStreak,
        longestStreak,
        lastCheckInDate: checkIns[0]?.date || null,
      },
    });
  })
);

export { router as checkInsRouter };
