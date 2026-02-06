import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.string().default('3001'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  // Public URL for OAuth callbacks (must be reachable by COROS/Garmin/Strava)
  PUBLIC_API_URL: z.string().url().optional(),

  // Supabase
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),

  // AI
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  DEFAULT_LLM_PROVIDER: z.enum(['anthropic', 'openai']).default('anthropic'),

  // Garmin
  GARMIN_CONSUMER_KEY: z.string().optional(),
  GARMIN_CONSUMER_SECRET: z.string().optional(),
  GARMIN_REQUEST_TOKEN_URL: z.string().url().optional(),
  GARMIN_ACCESS_TOKEN_URL: z.string().url().optional(),
  GARMIN_AUTHORIZE_URL: z.string().url().optional(),

  // COROS
  COROS_CLIENT_ID: z.string().optional(),
  COROS_CLIENT_SECRET: z.string().optional(),
  COROS_AUTH_URL: z.string().url().optional(),
  COROS_TOKEN_URL: z.string().url().optional(),

  // Strava
  STRAVA_CLIENT_ID: z.string().optional(),
  STRAVA_CLIENT_SECRET: z.string().optional(),

  // Encryption
  ENCRYPTION_KEY: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.format());
  // In development, continue with defaults for optional vars
  if (process.env.NODE_ENV === 'production') {
    process.exit(1);
  }
}

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  isDev: process.env.NODE_ENV !== 'production',
  publicApiUrl: process.env.PUBLIC_API_URL || (process.env.NODE_ENV === 'production' ? '' : `http://localhost:${process.env.PORT || '3001'}`),

  supabase: {
    url: process.env.SUPABASE_URL || '',
    anonKey: process.env.SUPABASE_ANON_KEY || '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  },

  ai: {
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
    openaiApiKey: process.env.OPENAI_API_KEY,
    defaultProvider: (process.env.DEFAULT_LLM_PROVIDER || 'anthropic') as 'anthropic' | 'openai',
  },

  garmin: {
    consumerKey: process.env.GARMIN_CONSUMER_KEY,
    consumerSecret: process.env.GARMIN_CONSUMER_SECRET,
    requestTokenUrl: process.env.GARMIN_REQUEST_TOKEN_URL || 'https://connectapi.garmin.com/oauth-service/oauth/request_token',
    accessTokenUrl: process.env.GARMIN_ACCESS_TOKEN_URL || 'https://connectapi.garmin.com/oauth-service/oauth/access_token',
    authorizeUrl: process.env.GARMIN_AUTHORIZE_URL || 'https://connect.garmin.com/oauthConfirm',
  },

  coros: {
    clientId: process.env.COROS_CLIENT_ID,
    clientSecret: process.env.COROS_CLIENT_SECRET,
    authUrl: process.env.COROS_AUTH_URL || 'https://open.coros.com/oauth2/authorize',
    tokenUrl: process.env.COROS_TOKEN_URL || 'https://open.coros.com/oauth2/token',
  },

  strava: {
    clientId: process.env.STRAVA_CLIENT_ID,
    clientSecret: process.env.STRAVA_CLIENT_SECRET,
    authUrl: 'https://www.strava.com/oauth/authorize',
    tokenUrl: 'https://www.strava.com/oauth/token',
  },

  encryption: {
    key: process.env.ENCRYPTION_KEY,
  },
};

export function validateRequiredEnv() {
  const required = [
    'SUPABASE_URL',
    'SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
  ];

  const missing = required.filter((key) => !process.env[key]);

  if (process.env.NODE_ENV === 'production') {
    if (!process.env.PUBLIC_API_URL) {
      missing.push('PUBLIC_API_URL');
    }
    if (!process.env.ALLOWED_ORIGINS) {
      missing.push('ALLOWED_ORIGINS');
    }
    if (!process.env.RATE_LIMIT_BACKEND) {
      console.warn('RATE_LIMIT_BACKEND not set in production. Defaulting to database.');
    }
  }

  if (missing.length > 0) {
    const message = `Missing required environment variables: ${missing.join(', ')}`;
    if (process.env.NODE_ENV === 'production') {
      throw new Error(message);
    }
    console.warn(message);
  }
}
