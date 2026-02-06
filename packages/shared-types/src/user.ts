export type Units = 'km' | 'mi';
export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';
export type SubscriptionTier = 'free' | 'pro';

export interface User {
  id: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  units: Units;
  timezone: string;
  experienceLevel: ExperienceLevel | null;
  subscriptionTier: SubscriptionTier;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  id: string;
  userId: string;
  preferredWorkoutDays: number[]; // 0-6 (Sun-Sat)
  unavailableDays: number[];
  maxLongRunKm: number | null;
  preferredLongRunDay: number | null;
  terrainAccess: TerrainType[];
  crossTrainingOptions: CrossTrainingType[];
  notificationsEnabled: boolean;
  notificationTime: string; // HH:mm format
  createdAt: string;
  updatedAt: string;
}

export type TerrainType = 'road' | 'track' | 'trail' | 'treadmill';
export type CrossTrainingType = 'bike' | 'swim' | 'elliptical' | 'rowing' | 'strength';

export interface UserProfile extends User {
  preferences: UserPreferences | null;
}
