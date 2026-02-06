import * as Linking from 'expo-linking';
import type {
  Plan,
  PlanDay,
  CheckIn,
  Activity,
  ApiResponse
} from '@ai-running-coach/shared-types';
import { createLogger } from '../utils/logger';
import { StorageAdapter } from './storage';

const log = createLogger('API');

// Use environment variable or default to localhost
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3001';

log.debug('Using API URL', { url: API_URL });

// Retry configuration
const MAX_RETRIES = 3;
const INITIAL_RETRY_DELAY = 1000; // 1 second

// Exponential backoff delay utility
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Determine if an error is retryable
const isRetryableError = (error: any): boolean => {
  // Network errors, timeouts, and 5xx server errors are retryable
  if (error instanceof TypeError && error.message.includes('fetch')) {
    return true; // Network error
  }
  if (error.message?.includes('NetworkError') || error.message?.includes('Failed to fetch')) {
    return true;
  }
  // 5xx server errors are retryable
  if (error.status >= 500 && error.status < 600) {
    return true;
  }
  // 408 Request Timeout, 429 Too Many Requests are retryable
  if (error.status === 408 || error.status === 429) {
    return true;
  }
  return false;
};

class ApiClient {
  private baseUrl: string;
  private cache = new Map<string, { expiry: number; data: ApiResponse<any> }>();
  private defaultTtlMs = 30_000;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  private async getAuthToken(): Promise<string | null> {
    try {
      return await StorageAdapter.getItem('auth_token');
    } catch {
      return null;
    }
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const token = await this.getAuthToken();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const url = `${this.baseUrl}${endpoint}`;
    log.debug(`${options.method || 'GET'} ${url}`, { hasAuth: !!token });

    const response = await fetch(url, {
      ...options,
      headers,
    });

    const data = await response.json();

    if (!response.ok) {
      log.error(`Error ${response.status}`, undefined, { endpoint, status: response.status });
      throw new Error(data.error?.message || 'An error occurred');
    }

    return data;
  }

  private getCacheKey(endpoint: string, options: RequestInit = {}): string {
    const method = (options.method || 'GET').toUpperCase();
    return `${method}:${endpoint}`;
  }

  private getCached<T>(key: string): ApiResponse<T> | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiry) {
      this.cache.delete(key);
      return null;
    }
    return entry.data as ApiResponse<T>;
  }

  private setCached<T>(key: string, data: ApiResponse<T>, ttlMs: number) {
    this.cache.set(key, { expiry: Date.now() + ttlMs, data });
  }

  private invalidateCache(prefixes: string[]) {
    if (prefixes.length === 0) return;
    for (const key of this.cache.keys()) {
      if (prefixes.some(prefix => key.includes(`:${prefix}`))) {
        this.cache.delete(key);
      }
    }
  }

  private async requestCached<T>(
    endpoint: string,
    options: RequestInit = {},
    ttlMs: number = this.defaultTtlMs
  ): Promise<ApiResponse<T>> {
    const method = (options.method || 'GET').toUpperCase();
    if (method !== 'GET') {
      return this.request<T>(endpoint, options);
    }

    const key = this.getCacheKey(endpoint, options);
    const cached = this.getCached<T>(key);
    if (cached) return cached;

    const data = await this.request<T>(endpoint, options);
    this.setCached(key, data, ttlMs);
    return data;
  }

  // Auth
  async signIn(email: string, password: string) {
    log.debug('Signing in user');
    const response = await this.request<{ session: { accessToken: string; refreshToken: string }; user: any }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    log.debug('Sign in response', { success: response.success });
    if (response.data?.session?.accessToken) {
      log.debug('Storing auth token');
      await StorageAdapter.setItem('auth_token', response.data.session.accessToken);
      if (response.data.session.refreshToken) {
        await StorageAdapter.setItem('refresh_token', response.data.session.refreshToken);
      }
      log.debug('Auth token stored successfully');
    } else {
      log.warn('No session token in response');
    }
    return response;
  }

  async signUp(email: string, password: string) {
    log.debug('Signing up user');
    const response = await this.request<{ session?: { accessToken: string; refreshToken: string }; user: any }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    log.debug('Sign up response', { success: response.success });
    if (response.data?.session?.accessToken) {
      log.debug('Storing auth token');
      await StorageAdapter.setItem('auth_token', response.data.session.accessToken);
      if (response.data.session.refreshToken) {
        await StorageAdapter.setItem('refresh_token', response.data.session.refreshToken);
      }
      log.debug('Auth token stored successfully');
    } else {
      log.warn('No session token in sign up response - user may need to sign in manually');
    }
    return response;
  }

  async signOut() {
    await StorageAdapter.removeItem('auth_token');
    await StorageAdapter.removeItem('refresh_token');
    this.invalidateCache(['/api/']);
  }

  async getProfile() {
    return this.requestCached<any>('/api/auth/me', {}, 10_000);
  }

  async deleteAccount() {
    return this.request<void>('/api/auth/me', {
      method: 'DELETE',
    });
  }

  // Plans
  async createPlan(questionnaire: Record<string, any>) {
    const response = await this.request<Plan>('/api/plans', {
      method: 'POST',
      body: JSON.stringify({ questionnaire }),
    });
    this.invalidateCache(['/api/plans', '/api/analytics']);
    return response;
  }

  async getPlans() {
    return this.requestCached<Plan[]>('/api/plans');
  }

  async getPlan(id: string) {
    return this.requestCached<Plan>(`/api/plans/${id}`);
  }

  async getPlanDays(planId: string, from?: string, to?: string) {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const query = params.toString() ? `?${params}` : '';
    return this.requestCached<PlanDay[]>(`/api/plans/${planId}/days${query}`, {}, 15_000);
  }

  async getPlanDay(dayId: string) {
    return this.requestCached<PlanDay>(`/api/plans/days/${dayId}`, {}, 15_000);
  }

  async updatePlanDay(planId: string, dayId: string, updates: Partial<PlanDay>) {
    const response = await this.request<PlanDay>(`/api/plans/${planId}/days/${dayId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    this.invalidateCache(['/api/plans', '/api/analytics']);
    return response;
  }

  async movePlanDay(planId: string, dayId: string, toDate: string) {
    const response = await this.request<void>(`/api/plans/${planId}/days/${dayId}/move`, {
      method: 'POST',
      body: JSON.stringify({ toDate }),
    });
    this.invalidateCache(['/api/plans', '/api/analytics']);
    return response;
  }

  async updatePlan(id: string, updates: Partial<Plan>) {
    const response = await this.request<Plan>(`/api/plans/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    this.invalidateCache(['/api/plans']);
    return response;
  }

  async archivePlan(id: string) {
    const response = await this.request<void>(`/api/plans/${id}`, {
      method: 'DELETE',
    });
    this.invalidateCache(['/api/plans', '/api/analytics']);
    return response;
  }

  // Check-ins
  async createCheckIn(checkIn: Omit<CheckIn, 'id' | 'createdAt'>) {
    const response = await this.request<CheckIn>('/api/check-ins', {
      method: 'POST',
      body: JSON.stringify(checkIn),
    });
    this.invalidateCache(['/api/check-ins', '/api/analytics', '/api/adapt']);
    return response;
  }

  async getCheckIns(from?: string, to?: string) {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const query = params.toString() ? `?${params}` : '';
    return this.requestCached<CheckIn[]>(`/api/check-ins${query}`, {}, 10_000);
  }

  async getTodayCheckIn() {
    return this.requestCached<CheckIn | null>('/api/check-ins/today', {}, 10_000);
  }

  async getCheckInStreak() {
    return this.requestCached<{ currentStreak: number; longestStreak: number; lastCheckInDate: string | null }>('/api/check-ins/streak', {}, 10_000);
  }

  // Activities
  async getActivities(from?: string, to?: string) {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const query = params.toString() ? `?${params}` : '';
    return this.requestCached<Activity[]>(`/api/activities${query}`, {}, 10_000);
  }

  async getActivity(id: string) {
    return this.requestCached<Activity>(`/api/activities/${id}`, {}, 10_000);
  }

  // Coach
  async sendCoachMessage(message: string, history?: Array<{ role: 'user' | 'assistant'; content: string }>) {
    return this.request<{ message?: string; response?: string; actions?: any[]; suggestedActions?: any[] }>('/api/coach/chat', {
      method: 'POST',
      body: JSON.stringify({ message, history }),
    });
  }

  // Analytics
  async getVolumeAnalytics(range: 'week' | 'month' | 'plan' = 'month') {
    return this.requestCached<any>(`/api/analytics/volume?range=${range}`, {}, 10_000);
  }

  async getComplianceAnalytics() {
    return this.requestCached<any>(`/api/analytics/compliance`, {}, 10_000);
  }

  async getFitnessAnalytics() {
    return this.requestCached<any>(`/api/analytics/fitness`, {}, 10_000);
  }

  async getTrainingPaces() {
    return this.requestCached<any>(`/api/analytics/paces`, {}, 10_000);
  }

  async getTrainingLoad() {
    return this.requestCached<{
      acute: number;
      chronic: number;
      ratio: number;
      status: 'low' | 'optimal' | 'high' | 'very_high';
      weeklyTrend: 'increasing' | 'stable' | 'decreasing';
      recommendation: string;
    }>('/api/analytics/load', {}, 10_000);
  }

  // Integrations
  async getIntegrations() {
    return this.requestCached<any[]>('/api/integrations', {}, 10_000);
  }

  async linkIntegration(provider: string) {
    const redirectUri = Linking.createURL('integrations/callback');
    return this.request<{ authorizationUrl: string; state: string }>(`/api/integrations/${provider}/link`, {
      method: 'POST',
      body: JSON.stringify({ redirectUri }),
    });
  }

  async unlinkIntegration(provider: string) {
    return this.request<void>(`/api/integrations/${provider}`, { method: 'DELETE' });
  }

  async exportWorkout(dayId: string, provider: string) {
    const response = await this.request<void>(`/api/integrations/${provider}/export/${dayId}`, {
      method: 'POST',
    });
    this.invalidateCache(['/api/plans', '/api/activities']);
    return response;
  }

  async getWorkoutExportText(dayId: string) {
    return this.requestCached<{ text: string; ics: string }>(`/api/plans/days/${dayId}/export-text`, {}, 60_000);
  }

  // Adaptations
  async getAdaptationStatus() {
    return this.requestCached<{ needsAdaptation: boolean; reason: string | null; fatigueScore: number }>('/api/adapt/status', {}, 10_000);
  }

  async requestAdaptation(reason?: string) {
    const response = await this.request<{ id: string; actions: any[]; rationale: string; status: string }>('/api/adapt/request', {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    this.invalidateCache(['/api/adapt', '/api/plans']);
    return response;
  }

  async applyAdaptation(adaptationId: string) {
    const response = await this.request<void>(`/api/adapt/${adaptationId}/apply`, {
      method: 'POST',
    });
    this.invalidateCache(['/api/adapt', '/api/plans', '/api/analytics']);
    return response;
  }

  async rejectAdaptation(adaptationId: string) {
    const response = await this.request<void>(`/api/adapt/${adaptationId}/reject`, {
      method: 'POST',
    });
    this.invalidateCache(['/api/adapt']);
    return response;
  }

  // Error reporting
  async reportClientError(payload: {
    message: string;
    stack?: string;
    route?: string;
    platform?: string;
    context?: Record<string, unknown>;
  }) {
    try {
      await this.request<void>('/api/errors/client', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch {
      // Swallow errors to avoid crash loops
    }
  }
}

export const api = new ApiClient(API_URL);
