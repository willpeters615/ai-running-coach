import { create } from 'zustand';
import { Platform } from 'react-native';
import { api } from '../lib/api';
import { supabase } from '../lib/supabase';
import { createLogger } from '../utils/logger';
import { StorageAdapter } from '../lib/storage';

const log = createLogger('Auth');

interface User {
  id: string;
  email: string;
  units?: 'km' | 'mi';
  timezone?: string;
  createdAt?: string;
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;

  // Actions
  initialize: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  handleOAuthCallback: (accessToken: string, refreshToken: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  isInitialized: false,
  error: null,

  // Initialize auth - called once on app start
  initialize: async () => {
    log.debug('Initializing');
    set({ isLoading: true });

    try {
      // On web, check if we're returning from OAuth (URL has hash with tokens)
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const hash = window.location.hash;
        if (hash && hash.includes('access_token')) {
          log.debug('Detected OAuth callback in URL');
          // Let Supabase handle the session from URL
          // Small delay to ensure Supabase processes the URL
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }

      // Check Supabase session first (handles OAuth redirects)
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      log.debug('Supabase session', { hasSession: !!session, hasError: !!sessionError });

      if (session?.access_token) {
        // Store the Supabase token in our storage for API calls
        log.debug('Storing Supabase token for API use');
        await StorageAdapter.setItem('auth_token', session.access_token);
        if (session.refresh_token) {
          await StorageAdapter.setItem('refresh_token', session.refresh_token);
        }

        // Fetch profile using this token
        try {
          const response = await api.getProfile();
          log.debug('Profile fetched successfully');
          set({
            user: response.data,
            isAuthenticated: true,
            isLoading: false,
            isInitialized: true,
          });

          // Clean up URL hash on web after successful auth
          if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hash) {
            window.history.replaceState(null, '', window.location.pathname);
          }
          return;
        } catch (error) {
          log.error('Profile fetch failed, clearing session', error);
          await StorageAdapter.removeItem('auth_token');
          await StorageAdapter.removeItem('refresh_token');
          await supabase.auth.signOut();
        }
      }

      // Fallback: check for our stored token (from email/password auth)
      const token = await StorageAdapter.getItem('auth_token');
      log.debug('Stored token', { hasToken: !!token });

      if (token) {
        // Verify token is still valid by fetching profile
        try {
          const response = await api.getProfile();
          log.debug('Profile fetched from stored token');
          set({
            user: response.data,
            isAuthenticated: true,
            isLoading: false,
            isInitialized: true,
          });
          return;
        } catch (error) {
          log.debug('Stored token invalid, clearing');
          await StorageAdapter.removeItem('auth_token');
          await StorageAdapter.removeItem('refresh_token');
        }
      }

      // No valid auth found
      log.debug('No valid auth found');
      set({
        user: null,
        isAuthenticated: false,
        isLoading: false,
        isInitialized: true,
      });
    } catch (error) {
      log.error('Initialization error', error);
      set({
        user: null,
        isAuthenticated: false,
        isLoading: false,
        isInitialized: true,
      });
    }
  },

  signIn: async (email: string, password: string) => {
    log.debug('Signing in user');
    set({ isLoading: true, error: null });

    try {
      const response = await api.signIn(email, password);
      log.debug('Sign in successful');
      const token = await StorageAdapter.getItem('auth_token');
      const isAuthenticated = !!token;

      set({
        user: response.data?.user,
        isAuthenticated,
        isLoading: false,
      });
    } catch (error) {
      log.error('Sign in failed', error);
      set({
        error: (error as Error).message,
        isLoading: false,
      });
      throw error;
    }
  },

  signUp: async (email: string, password: string) => {
    log.debug('Signing up user');
    set({ isLoading: true, error: null });

    try {
      const response = await api.signUp(email, password);
      log.debug('Sign up successful');
      const token = await StorageAdapter.getItem('auth_token');
      const isAuthenticated = !!token;

      set({
        user: response.data?.user,
        isAuthenticated,
        isLoading: false,
      });
    } catch (error) {
      log.error('Sign up failed', error);
      set({
        error: (error as Error).message,
        isLoading: false,
      });
      throw error;
    }
  },

  signInWithGoogle: async () => {
    // This just initiates the flow - actual auth is handled by handleOAuthCallback
    set({ isLoading: true, error: null });
  },

  handleOAuthCallback: async (accessToken: string, refreshToken: string) => {
    log.debug('Handling OAuth callback');
    set({ isLoading: true, error: null });

    try {
      // Store the token
      await StorageAdapter.setItem('auth_token', accessToken);
      if (refreshToken) {
        await StorageAdapter.setItem('refresh_token', refreshToken);
      }

      // Fetch user profile
      const response = await api.getProfile();
      log.debug('OAuth profile fetched');

      set({
        user: response.data,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (error) {
      log.error('OAuth callback failed', error);
      set({
        error: (error as Error).message,
        isLoading: false,
      });
      throw error;
    }
  },

  signOut: async () => {
    log.debug('Signing out');
    set({ isLoading: true });

    try {
      // Clear our stored tokens
      await StorageAdapter.removeItem('auth_token');
      await StorageAdapter.removeItem('refresh_token');

      // Also sign out of Supabase (for OAuth users)
      await supabase.auth.signOut();

      set({
        user: null,
        isAuthenticated: false,
        isLoading: false,
      });
    } catch (error) {
      log.error('Sign out error', error);
      // Still clear local state even if API call fails
      set({
        user: null,
        isAuthenticated: false,
        isLoading: false,
      });
    }
  },

  clearError: () => set({ error: null }),
}));
