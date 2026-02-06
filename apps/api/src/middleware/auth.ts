import { Request, Response, NextFunction } from 'express';
import { createUserClient, supabaseAdmin } from '../config/supabase.js';
import { AppError } from './errorHandler.js';

export interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    email: string;
    role?: string;
  };
  supabase: ReturnType<typeof createUserClient>;
}

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'No authorization token provided');
    }

    const token = authHeader.split(' ')[1];

    // Verify the JWT with Supabase
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !user) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid or expired token');
    }

    // Create a Supabase client with the user's token for RLS
    const userClient = createUserClient(token);

    // Attach user and client to request
    (req as AuthenticatedRequest).user = {
      id: user.id,
      email: user.email || '',
      role: user.role,
    };
    (req as AuthenticatedRequest).supabase = userClient;

    next();
  } catch (err) {
    next(err);
  }
};

// Optional auth - continues even without token
export const optionalAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const { data: { user } } = await supabaseAdmin.auth.getUser(token);

      if (user) {
        (req as AuthenticatedRequest).user = {
          id: user.id,
          email: user.email || '',
          role: user.role,
        };
        (req as AuthenticatedRequest).supabase = createUserClient(token);
      }
    }

    next();
  } catch {
    // Continue without auth on error
    next();
  }
};

// Check if user has pro subscription
export const requirePro = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const authReq = req as AuthenticatedRequest;

    if (!authReq.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    // Check subscription status
    const { data: profile } = await authReq.supabase
      .from('profiles')
      .select('subscription_tier')
      .eq('id', authReq.user.id)
      .single();

    if (!profile || profile.subscription_tier !== 'pro') {
      throw new AppError(403, 'SUBSCRIPTION_REQUIRED', 'Pro subscription required for this feature');
    }

    next();
  } catch (err) {
    next(err);
  }
};
