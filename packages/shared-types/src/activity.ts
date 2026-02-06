export type ActivitySource = 'garmin' | 'coros' | 'apple_health' | 'strava' | 'manual';

export interface Activity {
  id: string;
  userId: string;
  planDayId: string | null;
  source: ActivitySource;
  externalId: string | null;
  activityType: string | null;
  name: string | null;
  startedAt: string;
  durationSeconds: number | null;
  distanceMeters: number | null;
  elevationGainMeters: number | null;
  avgHeartRate: number | null;
  maxHeartRate: number | null;
  avgPaceSecondsPerKm: number | null;
  calories: number | null;
  laps: ActivityLap[] | null;
  splits: ActivitySplit[] | null;
  hrZonesTime: HRZoneTime[] | null;
  rawData: Record<string, unknown> | null;
  createdAt: string;
}

export interface ActivityLap {
  lapNumber: number;
  startTime: string;
  durationSeconds: number;
  distanceMeters: number;
  avgHeartRate: number | null;
  avgPaceSecondsPerKm: number | null;
  maxHeartRate: number | null;
}

export interface ActivitySplit {
  splitNumber: number;
  distanceMeters: number;
  durationSeconds: number;
  avgPaceSecondsPerKm: number;
  elevationChange: number | null;
}

export interface HRZoneTime {
  zone: number; // 1-5
  zoneName: string;
  durationSeconds: number;
  percentOfTotal: number;
}

export interface CreateActivityRequest {
  planDayId?: string;
  name: string;
  startedAt: string;
  durationSeconds: number;
  distanceMeters: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
  notes?: string;
}

export interface ActivitySummary {
  totalActivities: number;
  totalDistanceKm: number;
  totalDurationMin: number;
  avgPacePerKm: number;
  activitiesByType: Record<string, number>;
}
