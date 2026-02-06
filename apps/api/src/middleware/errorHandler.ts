import { Request, Response, NextFunction } from 'express';
import { validationResult } from 'express-validator';
import { config } from '../config/index.js';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'AppError';
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * express-validator result handler.
 *
 * NOTE: Routes can declare validators, but they don't run unless we check
 * `validationResult(req)` and return 400 on errors.
 */
export const validateRequest = (req: Request, _res: Response, next: NextFunction) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const errors = result.array({ onlyFirstError: true }).map(e => ({
    type: e.type,
    location: 'location' in e ? e.location : undefined,
    path: 'path' in e ? e.path : undefined,
    msg: e.msg,
    value: 'value' in e ? (e as any).value : undefined,
  }));

  return next(
    new AppError(400, 'VALIDATION_ERROR', 'Invalid request data', {
      errors,
    })
  );
};

export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  console.error('Error:', {
    requestId: (req as any).requestId,
    name: err.name,
    message: err.message,
    stack: config.isDev ? err.stack : undefined,
    path: req.path,
    method: req.method,
  });

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
  }

  // Validation errors from express-validator or zod
  if (err.name === 'ValidationError' || err.name === 'ZodError') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: config.isDev ? err : undefined,
      },
    });
  }

  // Supabase errors
  if ('code' in err && typeof (err as any).code === 'string') {
    const supabaseErr = err as any;
    if (supabaseErr.code === 'PGRST301') {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        },
      });
    }
  }

  // Default error
  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: config.isDev ? err.message : 'An unexpected error occurred',
      stack: config.isDev ? err.stack : undefined,
    },
  });
};

// Async route wrapper to catch errors
export const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};
