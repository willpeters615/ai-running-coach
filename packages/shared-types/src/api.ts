// Standard API response wrapper
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiError;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

// Pagination
export interface PaginatedRequest {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
  };
}

// Date range queries
export interface DateRangeRequest {
  from: string; // ISO date
  to: string;   // ISO date
}

// Analytics responses
export interface VolumeAnalytics {
  period: 'week' | 'month';
  data: Array<{
    date: string;
    plannedKm: number;
    actualKm: number;
    compliance: number;
  }>;
  totals: {
    plannedKm: number;
    actualKm: number;
    overallCompliance: number;
  };
}

export interface ComplianceAnalytics {
  period: 'week' | 'month' | 'plan';
  workoutsPlanned: number;
  workoutsCompleted: number;
  workoutsSkipped: number;
  workoutsModified: number;
  complianceRate: number;
  byType: Record<string, {
    planned: number;
    completed: number;
    rate: number;
  }>;
}

export interface FitnessAnalytics {
  currentVDOT: number | null;
  vdotHistory: Array<{
    date: string;
    vdot: number;
    source: string;
  }>;
  predictedTimes: {
    '5k': number;
    '10k': number;
    'half': number;
    'marathon': number;
  } | null;
  trainingLoad: {
    acute: number; // Last 7 days
    chronic: number; // Last 28 days
    ratio: number; // ACWR
    status: 'optimal' | 'high' | 'very_high' | 'low';
  };
}

// Error codes
export const ERROR_CODES = {
  // Auth errors
  UNAUTHORIZED: 'UNAUTHORIZED',
  INVALID_TOKEN: 'INVALID_TOKEN',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',

  // Validation errors
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_INPUT: 'INVALID_INPUT',

  // Resource errors
  NOT_FOUND: 'NOT_FOUND',
  ALREADY_EXISTS: 'ALREADY_EXISTS',

  // Plan errors
  PLAN_GENERATION_FAILED: 'PLAN_GENERATION_FAILED',
  INVALID_QUESTIONNAIRE: 'INVALID_QUESTIONNAIRE',
  PLAN_NOT_ACTIVE: 'PLAN_NOT_ACTIVE',

  // Device errors
  DEVICE_LINK_FAILED: 'DEVICE_LINK_FAILED',
  DEVICE_SYNC_FAILED: 'DEVICE_SYNC_FAILED',
  EXPORT_FAILED: 'EXPORT_FAILED',

  // Adaptation errors
  ADAPTATION_FAILED: 'ADAPTATION_FAILED',
  INSUFFICIENT_DATA: 'INSUFFICIENT_DATA',

  // Rate limiting
  RATE_LIMITED: 'RATE_LIMITED',

  // Server errors
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
} as const;

export type ErrorCode = typeof ERROR_CODES[keyof typeof ERROR_CODES];
