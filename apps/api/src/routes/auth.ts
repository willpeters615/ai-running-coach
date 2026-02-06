import { Router } from 'express';
import { body } from 'express-validator';
import { supabaseAdmin } from '../config/supabase.js';
import { asyncHandler, AppError, validateRequest } from '../middleware/errorHandler.js';
import { authenticate, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

// Sign up
router.post(
  '/signup',
  [
    body('email').isEmail().normalizeEmail(),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    console.log('[Auth] Signup attempt for:', email);

    // Use regular signUp instead of admin.createUser for better local dev compatibility
    const { data, error } = await supabaseAdmin.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: undefined, // No email confirmation needed for local dev
      },
    });

    if (error) {
      console.error('[Auth] Supabase signUp error:', error.message, error);
      if (error.message.includes('already registered') || error.message.includes('already been registered')) {
        throw new AppError(400, 'ALREADY_EXISTS', 'Email already registered');
      }
      throw new AppError(400, 'SIGNUP_FAILED', error.message);
    }

    if (!data.user) {
      throw new AppError(400, 'SIGNUP_FAILED', 'Failed to create user');
    }

    console.log('[Auth] User created successfully:', data.user.id);

    // Create or update profile (upsert to handle existing profiles)
    const { error: profileError } = await supabaseAdmin.from('profiles').upsert({
      id: data.user.id,
      email: data.user.email,
      onboarding_completed: false,
    }, {
      onConflict: 'id',
      ignoreDuplicates: false,
    });

    if (profileError) {
      console.error('[Auth] Profile creation error:', profileError);
      // Don't fail the signup if profile creation fails - it can be created later
    } else {
      console.log('[Auth] Profile created/updated successfully');
    }

    // If we got a session directly from signUp (email confirmation disabled), use it
    if (data.session) {
      console.log('[Auth] Signup successful with session, returning tokens');
      res.status(201).json({
        success: true,
        data: {
          user: {
            id: data.user.id,
            email: data.user.email,
          },
          session: {
            accessToken: data.session.access_token,
            refreshToken: data.session.refresh_token,
            expiresIn: data.session.expires_in,
            expiresAt: data.session.expires_at,
          },
        },
      });
      return;
    }

    // If no session (email confirmation required), try to sign in
    console.log('[Auth] No session from signup, attempting sign in:', email);
    const { data: signInData, error: signInError } = await supabaseAdmin.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      console.error('[Auth] Auto sign-in failed after signup:', signInError.message);
    }

    if (signInError || !signInData.session) {
      // User created but couldn't auto-login, still return success
      console.warn('[Auth] No session returned after signup, user needs to sign in manually');
      res.status(201).json({
        success: true,
        data: {
          user: {
            id: data.user.id,
            email: data.user.email,
          },
          message: 'Account created successfully. Please sign in.',
        },
      });
      return;
    }

    console.log('[Auth] Signup successful with session, returning tokens');

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: data.user.id,
          email: data.user.email,
        },
        session: {
          accessToken: signInData.session.access_token,
          refreshToken: signInData.session.refresh_token,
          expiresIn: signInData.session.expires_in,
          expiresAt: signInData.session.expires_at,
        },
      },
    });
  })
);

// Sign in
router.post(
  '/login',
  [
    body('email').isEmail().normalizeEmail(),
    body('password').notEmpty(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    console.log('[Auth] Login attempt for:', email);

    const { data, error } = await supabaseAdmin.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      console.error('[Auth] Login failed:', error.message);
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    console.log('[Auth] Login successful, returning session tokens');
    res.json({
      success: true,
      data: {
        user: {
          id: data.user.id,
          email: data.user.email,
        },
        session: {
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
          expiresIn: data.session.expires_in,
          expiresAt: data.session.expires_at,
        },
      },
    });
  })
);

// Refresh token
router.post(
  '/refresh',
  [body('refreshToken').notEmpty()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body;

    const { data, error } = await supabaseAdmin.auth.refreshSession({
      refresh_token: refreshToken,
    });

    if (error || !data.session) {
      throw new AppError(401, 'TOKEN_EXPIRED', 'Refresh token expired or invalid');
    }

    res.json({
      success: true,
      data: {
        session: {
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
          expiresIn: data.session.expires_in,
          expiresAt: data.session.expires_at,
        },
      },
    });
  })
);

// Get current user profile
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;

    let { data: profile, error } = await supabase
      .from('profiles')
      .select('*, user_preferences(*)')
      .eq('id', user.id)
      .single();

    // If profile doesn't exist (e.g., OAuth user), create one
    if (error?.code === 'PGRST116' || !profile) {
      console.log('[Auth] Creating profile for OAuth user:', user.email);
      const { data: newProfile, error: createError } = await supabase
        .from('profiles')
        .insert({
          id: user.id,
          email: user.email,
          onboarding_completed: false,
        })
        .select()
        .single();

      if (createError) {
        console.error('[Auth] Failed to create profile:', createError);
        throw new AppError(500, 'PROFILE_CREATE_FAILED', 'Failed to create user profile');
      }

      profile = newProfile;
    } else if (error) {
      throw new AppError(500, 'PROFILE_FETCH_FAILED', error.message);
    }

    res.json({
      success: true,
      data: profile,
    });
  })
);

// Update profile
router.patch(
  '/me',
  authenticate,
  [
    body('displayName').optional().isString(),
    body('units').optional().isIn(['km', 'mi']),
    body('timezone').optional().isString(),
    body('onboardingCompleted').optional().isBoolean(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const updates = req.body;

    const dbUpdates: Record<string, any> = {};
    if (updates.displayName !== undefined) dbUpdates.display_name = updates.displayName;
    if (updates.units) dbUpdates.units = updates.units;
    if (updates.timezone) dbUpdates.timezone = updates.timezone;
    if (updates.onboardingCompleted !== undefined) dbUpdates.onboarding_completed = updates.onboardingCompleted;
    if (updates.experienceLevel) dbUpdates.experience_level = updates.experienceLevel;
    dbUpdates.updated_at = new Date().toISOString();

    const { data: profile, error } = await supabase
      .from('profiles')
      .update(dbUpdates)
      .eq('id', user.id)
      .select()
      .single();

    if (error) throw error;

    res.json({
      success: true,
      data: profile,
    });
  })
);

// Delete account
router.delete(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const { user } = req as AuthenticatedRequest;

    console.log('[Auth] Deleting account for user:', user.id);

    // Delete user via Supabase Admin API
    // This will cascade delete all related data (plans, activities, check-ins, etc.)
    const { error } = await supabaseAdmin.auth.admin.deleteUser(user.id);

    if (error) {
      console.error('[Auth] Failed to delete user:', error);
      throw new AppError(500, 'DELETE_FAILED', 'Failed to delete account');
    }

    console.log('[Auth] Account deleted successfully');
    res.json({
      success: true,
      message: 'Account deleted successfully',
    });
  })
);

// Sign out (client-side only, just confirm)
router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      message: 'Logged out successfully',
    });
  })
);

export { router as authRouter };
