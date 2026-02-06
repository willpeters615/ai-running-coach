export type DeviceProvider = 'garmin' | 'coros' | 'apple_health' | 'strava';
export type DeviceLinkStatus = 'active' | 'expired' | 'revoked';

export interface DeviceLink {
  id: string;
  userId: string;
  provider: DeviceProvider;
  providerUserId: string | null;
  status: DeviceLinkStatus;
  scopes: string[];
  lastSyncAt: string | null;
  createdAt: string;
}

export interface DeviceLinkRequest {
  provider: DeviceProvider;
  redirectUri: string;
}

export interface DeviceLinkResponse {
  authorizationUrl: string;
  state: string;
}

export interface DeviceOAuthCallback {
  provider: DeviceProvider;
  code: string;
  state: string;
}

export interface DeviceSyncStatus {
  provider: DeviceProvider;
  lastSyncAt: string | null;
  syncInProgress: boolean;
  lastError: string | null;
  activitiesSynced: number;
  workoutsExported: number;
}

// Garmin-specific types
export interface GarminWorkoutExport {
  workoutId: string;
  workoutName: string;
  sport: 'RUNNING';
  steps: GarminWorkoutStep[];
}

export interface GarminWorkoutStep {
  type: 'warmup' | 'cooldown' | 'interval' | 'recovery' | 'rest';
  stepOrder: number;
  intensity: 'ACTIVE' | 'REST' | 'WARMUP' | 'COOLDOWN';
  durationType: 'TIME' | 'DISTANCE' | 'OPEN';
  durationValue?: number; // seconds or meters
  targetType: 'PACE' | 'HEART_RATE' | 'NO_TARGET';
  targetValueLow?: number;
  targetValueHigh?: number;
  repeatCount?: number;
  steps?: GarminWorkoutStep[]; // For repeat groups
}

// COROS-specific types
export interface COROSWorkoutExport {
  name: string;
  sport: 'run';
  steps: COROSWorkoutStep[];
}

export interface COROSWorkoutStep {
  type: 'warmup' | 'work' | 'recovery' | 'cooldown';
  target: {
    type: 'pace' | 'heartrate' | 'open';
    min?: number;
    max?: number;
  };
  duration: {
    type: 'time' | 'distance';
    value: number;
  };
  repeat?: number;
}

// Apple HealthKit types
export interface AppleWorkoutExport {
  activityType: 'running';
  startDate: Date;
  endDate: Date;
  metadata: {
    HKWorkoutBrandName: string;
    HKIndoorWorkout: boolean;
  };
  workoutEvents?: AppleWorkoutEvent[];
}

export interface AppleWorkoutEvent {
  type: 'pause' | 'resume' | 'lap' | 'segment';
  startDate: Date;
  endDate?: Date;
  metadata?: Record<string, unknown>;
}

// Webhook payloads
export interface GarminWebhookPayload {
  userId: string;
  userAccessToken: string;
  activityId: number;
  activityType: string;
  startTimeInSeconds: number;
  startTimeOffsetInSeconds: number;
  activityName: string;
  durationInSeconds: number;
  distanceInMeters: number;
  averageHeartRateInBeatsPerMinute?: number;
  averageSpeedInMetersPerSecond?: number;
}

export interface COROSWebhookPayload {
  userId: string;
  activityId: string;
  sport: string;
  startTime: number;
  duration: number;
  distance: number;
  avgHr?: number;
}
