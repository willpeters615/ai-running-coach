import { Router } from 'express';
import { body } from 'express-validator';
import { optionalAuth, AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, validateRequest } from '../middleware/errorHandler.js';
import { supabaseAdmin } from '../config/supabase.js';

const router = Router();

router.use(optionalAuth);

router.post(
  '/client',
  [
    body('message').isString().notEmpty().isLength({ max: 2000 }),
    body('stack').optional().isString().isLength({ max: 20000 }),
    body('route').optional().isString().isLength({ max: 512 }),
    body('platform').optional().isString().isLength({ max: 64 }),
    body('context').optional().isObject(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const { message, stack, route, platform, context } = req.body;

    await supabaseAdmin
      .from('client_errors')
      .insert({
        user_id: authReq.user?.id || null,
        platform: platform || null,
        route: route || null,
        message,
        stack: stack || null,
        context: context || null,
      });

    res.status(204).send();
  })
);

export { router as errorsRouter };
