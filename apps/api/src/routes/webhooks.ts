import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { supabaseAdmin } from '../config/supabase.js';

const router = Router();

// Garmin webhook
router.post(
  '/garmin',
  asyncHandler(async (req, res) => {
    const payload = req.body;

    console.log('Garmin webhook received:', JSON.stringify(payload, null, 2));

    // Garmin sends different types of webhooks
    if (payload.activityDetails) {
      // Activity uploaded
      for (const activity of payload.activityDetails) {
        await processGarminActivity(activity);
      }
    }

    if (payload.deregistrations) {
      // User disconnected
      for (const dereg of payload.deregistrations) {
        await supabaseAdmin
          .from('device_links')
          .update({ status: 'revoked' })
          .eq('provider', 'garmin')
          .eq('provider_user_id', dereg.userId);
      }
    }

    res.status(200).json({ success: true });
  })
);

// COROS webhook
router.post(
  '/coros',
  asyncHandler(async (req, res) => {
    const payload = req.body;

    console.log('COROS webhook received:', JSON.stringify(payload, null, 2));

    if (payload.sport === 'run' || payload.sport === 'trail_run') {
      await processCOROSActivity(payload);
    }

    res.status(200).json({ success: true });
  })
);

// Strava webhook verification
router.get(
  '/strava',
  asyncHandler(async (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === process.env.STRAVA_VERIFY_TOKEN) {
      res.json({ 'hub.challenge': challenge });
    } else {
      res.status(403).json({ error: 'Verification failed' });
    }
  })
);

// Strava webhook events
router.post(
  '/strava',
  asyncHandler(async (req, res) => {
    const payload = req.body;

    console.log('Strava webhook received:', JSON.stringify(payload, null, 2));

    if (payload.aspect_type === 'create' && payload.object_type === 'activity') {
      await processStravaActivity(payload);
    }

    res.status(200).json({ success: true });
  })
);

async function processGarminActivity(activity: any) {
  // Find user by Garmin user ID
  const { data: link } = await supabaseAdmin
    .from('device_links')
    .select('user_id')
    .eq('provider', 'garmin')
    .eq('provider_user_id', activity.userId)
    .single();

  if (!link) {
    console.log('No linked user found for Garmin user:', activity.userId);
    return;
  }

  // Check for duplicate
  const { data: existing } = await supabaseAdmin
    .from('activities')
    .select('id')
    .eq('source', 'garmin')
    .eq('external_id', activity.activityId.toString())
    .single();

  if (existing) {
    console.log('Activity already exists:', activity.activityId);
    return;
  }

  // Create activity
  const { data: newActivity, error } = await supabaseAdmin
    .from('activities')
    .insert({
      user_id: link.user_id,
      source: 'garmin',
      external_id: activity.activityId.toString(),
      activity_type: mapGarminActivityType(activity.activityType),
      name: activity.activityName,
      started_at: new Date(activity.startTimeInSeconds * 1000).toISOString(),
      duration_seconds: activity.durationInSeconds,
      distance_meters: activity.distanceInMeters,
      avg_heart_rate: activity.averageHeartRateInBeatsPerMinute,
      avg_pace_seconds_per_km: activity.distanceInMeters > 0
        ? (activity.durationInSeconds / (activity.distanceInMeters / 1000))
        : null,
      raw_data: activity,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating activity:', error);
    return;
  }

  // Try to match with plan day
  await matchActivityToPlanDay(newActivity);

  console.log('Created activity from Garmin:', newActivity.id);
}

async function processCOROSActivity(activity: any) {
  const { data: link } = await supabaseAdmin
    .from('device_links')
    .select('user_id')
    .eq('provider', 'coros')
    .eq('provider_user_id', activity.userId)
    .single();

  if (!link) return;

  const { data: existing } = await supabaseAdmin
    .from('activities')
    .select('id')
    .eq('source', 'coros')
    .eq('external_id', activity.activityId)
    .single();

  if (existing) return;

  const { data: newActivity } = await supabaseAdmin
    .from('activities')
    .insert({
      user_id: link.user_id,
      source: 'coros',
      external_id: activity.activityId,
      activity_type: 'run',
      name: activity.name || 'COROS Run',
      started_at: new Date(activity.startTime * 1000).toISOString(),
      duration_seconds: activity.duration,
      distance_meters: activity.distance,
      avg_heart_rate: activity.avgHr,
      raw_data: activity,
    })
    .select()
    .single();

  if (newActivity) {
    await matchActivityToPlanDay(newActivity);
  }
}

async function processStravaActivity(webhook: any) {
  const { data: link } = await supabaseAdmin
    .from('device_links')
    .select('user_id, access_token_encrypted')
    .eq('provider', 'strava')
    .eq('provider_user_id', webhook.owner_id.toString())
    .single();

  if (!link) return;

  // In production, fetch full activity details from Strava API
  // For now, just log
  console.log('Would fetch Strava activity:', webhook.object_id);
}

async function matchActivityToPlanDay(activity: any) {
  // Find plan day on same date (use user's active plan)
  const activityDate = activity.started_at.split('T')[0];

  const { data: plan } = await supabaseAdmin
    .from('plans')
    .select('id')
    .eq('user_id', activity.user_id)
    .eq('status', 'active')
    .single();

  if (!plan) return;

  const { data: planDay } = await supabaseAdmin
    .from('plan_days')
    .select('id, plan_id, week_id, completed_activity_id')
    .eq('plan_id', plan.id)
    .eq('date', activityDate)
    .neq('workout_type', 'rest')
    .single();

  if (planDay && !planDay.completed_activity_id) {
    // Link activity to plan day
    await supabaseAdmin
      .from('activities')
      .update({ plan_day_id: planDay.id })
      .eq('id', activity.id);

    await supabaseAdmin
      .from('plan_days')
      .update({
        status: 'completed',
        completed_activity_id: activity.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', planDay.id);

    console.log('Matched activity to plan day:', planDay.id);
  }
}

function mapGarminActivityType(garminType: string): string {
  const typeMap: Record<string, string> = {
    running: 'run',
    trail_running: 'trail_run',
    treadmill_running: 'treadmill',
    track_running: 'track',
  };
  return typeMap[garminType.toLowerCase()] || 'run';
}

export { router as webhooksRouter };
