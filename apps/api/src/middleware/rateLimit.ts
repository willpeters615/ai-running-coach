import { Request, Response, NextFunction } from 'express';
import { config } from '../config/index.js';
import { supabaseAdmin } from '../config/supabase.js';

type Entry = { count: number; resetAt: number };

export function createRateLimiter(opts: { windowMs: number; max: number }) {
  const backend = process.env.RATE_LIMIT_BACKEND || (config.nodeEnv === 'production' ? 'database' : 'memory');
  const buckets = new Map<string, Entry>();

  if (config.nodeEnv === 'production' && backend === 'memory') {
    console.warn('RATE_LIMIT_BACKEND is set to memory in production. This is not recommended.');
  }

  return async (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = `${req.ip}:${req.path}`;
    if (backend === 'database') {
      try {
        const { data, error } = await supabaseAdmin.rpc('rate_limit_hit', {
          p_key: key,
          p_window_ms: opts.windowMs,
        });

        if (error) throw error;

        const row = Array.isArray(data) ? data[0] : data;
        const count = row?.count ?? 1;
        const resetAt = row?.reset_at ? new Date(row.reset_at).getTime() : now + opts.windowMs;

        const remaining = Math.max(0, opts.max - count);
        res.setHeader('x-ratelimit-limit', String(opts.max));
        res.setHeader('x-ratelimit-remaining', String(remaining));
        res.setHeader('x-ratelimit-reset', String(Math.floor(resetAt / 1000)));

        if (count > opts.max) {
          return res.status(429).json({
            success: false,
            error: {
              code: 'RATE_LIMITED',
              message: 'Too many requests. Please try again later.',
            },
          });
        }

        return next();
      } catch (err) {
        console.warn('Rate limiter failed, falling back to memory', err);
      }
    }

    const current = buckets.get(key);

    if (!current || now >= current.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
      res.setHeader('x-ratelimit-limit', String(opts.max));
      res.setHeader('x-ratelimit-remaining', String(Math.max(0, opts.max - 1)));
      res.setHeader('x-ratelimit-reset', String(Math.floor((now + opts.windowMs) / 1000)));
      return next();
    }

    current.count += 1;
    buckets.set(key, current);

    const remaining = Math.max(0, opts.max - current.count);
    res.setHeader('x-ratelimit-limit', String(opts.max));
    res.setHeader('x-ratelimit-remaining', String(remaining));
    res.setHeader('x-ratelimit-reset', String(Math.floor(current.resetAt / 1000)));

    if (current.count > opts.max) {
      return res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please try again later.',
        },
      });
    }

    return next();
  };
}

