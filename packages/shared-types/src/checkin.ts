export type SleepQuality = 'poor' | 'fair' | 'good' | 'excellent';

export interface CheckIn {
  id: string;
  userId: string;
  date: string;
  rpe: number | null; // 1-10
  sleepQuality: SleepQuality | null;
  sleepHours: number | null;
  soreness: number | null; // 1-5
  sorenessLocation: string[] | null;
  energyLevel: number | null; // 1-5
  stressLevel: number | null; // 1-5
  notes: string | null;
  createdAt: string;
}

export interface CreateCheckInRequest {
  date: string;
  rpe?: number;
  sleepQuality?: SleepQuality;
  sleepHours?: number;
  soreness?: number;
  sorenessLocation?: string[];
  energyLevel?: number;
  stressLevel?: number;
  notes?: string;
}

export interface CheckInStreak {
  currentStreak: number;
  longestStreak: number;
  lastCheckInDate: string | null;
}

// RPE scale descriptions
export const RPE_SCALE: Record<number, string> = {
  1: 'Very Light - Barely any effort',
  2: 'Light - Easy conversation pace',
  3: 'Light - Comfortable effort',
  4: 'Moderate - Slightly harder',
  5: 'Moderate - Can still talk',
  6: 'Moderate-Hard - Conversation difficult',
  7: 'Hard - Short phrases only',
  8: 'Very Hard - Cannot talk',
  9: 'Very Very Hard - Maximum sustainable',
  10: 'Maximum - All out effort',
};

export const SORENESS_SCALE: Record<number, string> = {
  1: 'None - Feeling fresh',
  2: 'Mild - Slight tightness',
  3: 'Moderate - Noticeable but manageable',
  4: 'High - Affecting movement',
  5: 'Severe - Need rest',
};

export const SORENESS_LOCATIONS = [
  'calves',
  'shins',
  'knees',
  'quads',
  'hamstrings',
  'glutes',
  'hip_flexors',
  'lower_back',
  'achilles',
  'feet',
  'ankles',
  'it_band',
] as const;

export type SorenessLocation = typeof SORENESS_LOCATIONS[number];
