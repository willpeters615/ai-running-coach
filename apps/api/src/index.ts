import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config, validateRequiredEnv } from './config/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { requestId } from './middleware/requestId.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { supabaseAdmin } from './config/supabase.js';

// Route imports
import { authRouter } from './routes/auth.js';
import { plansRouter } from './routes/plans.js';
import { checkInsRouter } from './routes/checkins.js';
import { activitiesRouter } from './routes/activities.js';
import { integrationsRouter } from './routes/integrations.js';
import { coachRouter } from './routes/coach.js';
import { adaptRouter } from './routes/adapt.js';
import { analyticsRouter } from './routes/analytics.js';
import { webhooksRouter } from './routes/webhooks.js';
import { errorsRouter } from './routes/errors.js';

const app = express();

if (config.nodeEnv === 'production') {
  app.set('trust proxy', 1);
}

// Validate required environment before boot
validateRequiredEnv();

// Security middleware
app.use(helmet());
app.use(cors({
  origin: config.isDev
    ? ['http://localhost:3000', 'http://localhost:8081', 'exp://localhost:8081']
    : process.env.ALLOWED_ORIGINS?.split(',') || [],
  credentials: true,
}));

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Request correlation
app.use(requestId);

// Logging
app.use(requestLogger);

// Basic rate limiting (in-memory; good enough for Beta)
app.use(
  createRateLimiter({
    windowMs: 60_000,
    max: 120,
  })
);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Readiness check (verifies DB connectivity)
app.get('/ready', async (_req, res) => {
  try {
    const { error } = await supabaseAdmin.from('plans').select('id').limit(1);
    if (error) {
      return res.status(503).json({ status: 'unready', reason: 'db', error: error.message });
    }
    return res.json({ status: 'ready' });
  } catch (err: any) {
    return res.status(503).json({ status: 'unready', reason: 'exception', error: err?.message || 'unknown' });
  }
});

// API routes
app.use('/api/auth', authRouter);
app.use('/api/plans', plansRouter);
app.use('/api/check-ins', checkInsRouter);
app.use('/api/activities', activitiesRouter);
app.use('/api/integrations', integrationsRouter);
app.use('/api/coach', coachRouter);
app.use('/api/adapt', adaptRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/errors', errorsRouter);
app.use('/webhooks', webhooksRouter);

// Error handling
app.use(errorHandler);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.path} not found`,
    },
  });
});

// Start server unless we're running tests
const isTestEnv = process.env.NODE_ENV === 'test';

if (!isTestEnv) {
  const host = process.env.HOST || '0.0.0.0';
  const server = app.listen(config.port, host, () => {
    console.log(`🏃 AI Running Coach API running on http://${host}:${config.port}`);
    console.log(`   Environment: ${config.nodeEnv}`);
  });

  // Graceful shutdown
  process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully');
    server.close(() => {
      console.log('Server closed');
      process.exit(0);
    });
  });
}

export { app };
