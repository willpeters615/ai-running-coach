import { Router } from 'express';
import { param, body } from 'express-validator';
import { authenticate, AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, AppError, validateRequest } from '../middleware/errorHandler.js';
import { config } from '../config/index.js';
import { supabaseAdmin } from '../config/supabase.js';
import { createSignedState, verifySignedState } from '../utils/oauthState.js';
import { decryptString, encryptString } from '../utils/crypto.js';
import { garminAccessToken, garminRequestToken } from '../integrations/garminOAuth1.js';

const router = Router();

function requireOAuthConfig(condition: any, message: string) {
  if (!condition) throw new AppError(500, 'CONFIG_ERROR', message);
}

function requirePublicApiUrl() {
  // Must be reachable by provider redirect
  if (!config.publicApiUrl) {
    throw new AppError(500, 'CONFIG_ERROR', 'PUBLIC_API_URL is required for OAuth callbacks');
  }
}

function requireEncryptionKey() {
  if (!config.encryption.key) {
    throw new AppError(500, 'CONFIG_ERROR', 'ENCRYPTION_KEY is required for integrations');
  }
}

// OAuth callback endpoint (NO auth header; providers redirect here)
router.get(
  '/:provider/callback',
  asyncHandler(async (req, res) => {
    const { provider } = req.params;

    // OAuth2 providers: code + state
    const code = typeof req.query.code === 'string' ? req.query.code : undefined;
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;

    // OAuth1 (Garmin): oauth_token + oauth_verifier (+ state in callback URL)
    const oauthToken = typeof req.query.oauth_token === 'string' ? req.query.oauth_token : undefined;
    const oauthVerifier = typeof req.query.oauth_verifier === 'string' ? req.query.oauth_verifier : undefined;

    if (!state) {
      throw new AppError(400, 'INVALID_STATE', 'Missing OAuth state');
    }
    requireEncryptionKey();

    const payload = verifySignedState(state) as any;
    if (!payload?.userId || payload?.provider !== provider || !payload?.redirectUri) {
      throw new AppError(400, 'INVALID_STATE', 'Invalid OAuth state payload');
    }

    try {
      if (provider === 'coros') {
        if (!code) throw new AppError(400, 'MISSING_CODE', 'Missing OAuth code');
        requireOAuthConfig(config.coros.clientId && config.coros.clientSecret, 'COROS integration not configured');
        requirePublicApiUrl();

        const tokenResp = await fetch(config.coros.tokenUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: config.coros.clientId!,
            client_secret: config.coros.clientSecret!,
            grant_type: 'authorization_code',
            code,
            redirect_uri: `${config.publicApiUrl}/api/integrations/coros/callback`,
          }).toString(),
        });

        const tokenJson: any = await tokenResp.json().catch(async () => ({ raw: await tokenResp.text() }));
        if (!tokenResp.ok) {
          throw new AppError(400, 'TOKEN_EXCHANGE_FAILED', 'Failed to exchange COROS code for tokens', { tokenJson });
        }

        const accessToken = tokenJson.access_token;
        const refreshToken = tokenJson.refresh_token;
        const expiresIn = tokenJson.expires_in;
        const providerUserId = tokenJson.user_id || tokenJson.openId || tokenJson.open_id || null;

        if (!accessToken) {
          throw new AppError(400, 'TOKEN_EXCHANGE_FAILED', 'COROS token response missing access_token', { tokenJson });
        }

        const tokenExpiresAt =
          typeof expiresIn === 'number'
            ? new Date(Date.now() + expiresIn * 1000).toISOString()
            : null;

        await supabaseAdmin
          .from('device_links')
          .upsert(
            {
              user_id: payload.userId,
              provider: 'coros',
              provider_user_id: providerUserId,
              status: 'active',
              access_token_encrypted: encryptString(accessToken),
              refresh_token_encrypted: refreshToken ? encryptString(refreshToken) : null,
              token_expires_at: tokenExpiresAt,
              scopes: tokenJson.scope ? String(tokenJson.scope).split(/[ ,+]/).filter(Boolean) : ['read_workout', 'write_workout'],
              last_sync_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,provider' }
          );
      } else if (provider === 'strava') {
        if (!code) throw new AppError(400, 'MISSING_CODE', 'Missing OAuth code');
        requireOAuthConfig(config.strava.clientId && config.strava.clientSecret, 'STRAVA integration not configured');
        requirePublicApiUrl();

        const tokenResp = await fetch(config.strava.tokenUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: config.strava.clientId!,
            client_secret: config.strava.clientSecret!,
            code,
            grant_type: 'authorization_code',
          }).toString(),
        });

        const tokenJson: any = await tokenResp.json().catch(async () => ({ raw: await tokenResp.text() }));
        if (!tokenResp.ok) {
          throw new AppError(400, 'TOKEN_EXCHANGE_FAILED', 'Failed to exchange Strava code for tokens', { tokenJson });
        }

        const accessToken = tokenJson.access_token;
        const refreshToken = tokenJson.refresh_token;
        const expiresAt = tokenJson.expires_at;
        const athleteId = tokenJson.athlete?.id ? String(tokenJson.athlete.id) : null;

        if (!accessToken) {
          throw new AppError(400, 'TOKEN_EXCHANGE_FAILED', 'Strava token response missing access_token', { tokenJson });
        }

        await supabaseAdmin
          .from('device_links')
          .upsert(
            {
              user_id: payload.userId,
              provider: 'strava',
              provider_user_id: athleteId,
              status: 'active',
              access_token_encrypted: encryptString(accessToken),
              refresh_token_encrypted: refreshToken ? encryptString(refreshToken) : null,
              token_expires_at: expiresAt ? new Date(expiresAt * 1000).toISOString() : null,
              scopes: tokenJson.scope ? String(tokenJson.scope).split(',').map((s: string) => s.trim()).filter(Boolean) : ['activity:read_all', 'activity:write'],
              last_sync_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,provider' }
          );
      } else if (provider === 'garmin') {
        // OAuth1a: exchange request token + verifier -> access token
        if (!oauthToken || !oauthVerifier) {
          throw new AppError(400, 'MISSING_OAUTH_PARAMS', 'Missing oauth_token or oauth_verifier');
        }
        requireOAuthConfig(config.garmin.consumerKey && config.garmin.consumerSecret, 'Garmin integration not configured');

        // Look up the request token secret saved during link step
        const { data: pending } = await supabaseAdmin
          .from('device_links')
          .select('access_token_encrypted')
          .eq('user_id', payload.userId)
          .eq('provider', 'garmin')
          .eq('status', 'pending')
          .eq('provider_user_id', oauthToken)
          .single();

        if (!pending?.access_token_encrypted) {
          throw new AppError(400, 'INVALID_STATE', 'Missing pending Garmin request token');
        }

        const requestTokenSecret = decryptString(pending.access_token_encrypted);

        const tokens = await garminAccessToken({
          accessTokenUrl: config.garmin.accessTokenUrl,
          consumerKey: config.garmin.consumerKey!,
          consumerSecret: config.garmin.consumerSecret!,
          oauthToken,
          oauthTokenSecret: requestTokenSecret,
          oauthVerifier,
        });

        await supabaseAdmin
          .from('device_links')
          .upsert(
            {
              user_id: payload.userId,
              provider: 'garmin',
              provider_user_id: null,
              status: 'active',
              access_token_encrypted: encryptString(tokens.accessToken),
              refresh_token_encrypted: encryptString(tokens.accessTokenSecret),
              token_expires_at: null,
              scopes: ['read_activity', 'write_workout'],
              last_sync_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,provider' }
          );
      } else {
        throw new AppError(400, 'INVALID_PROVIDER', 'Unknown provider');
      }
    } catch (e: any) {
      // Redirect back to app with failure
      const redirect = new URL(payload.redirectUri);
      redirect.searchParams.set('provider', provider);
      redirect.searchParams.set('status', 'error');
      redirect.searchParams.set('message', e?.message || 'OAuth failed');
      return res.redirect(redirect.toString());
    }

    const redirect = new URL(payload.redirectUri);
    redirect.searchParams.set('provider', provider);
    redirect.searchParams.set('status', 'success');
    return res.redirect(redirect.toString());
  })
);

// All routes below require authentication
router.use(authenticate);

// List linked devices
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;

    const { data: links, error } = await supabase
      .from('device_links')
      .select('id, provider, status, last_sync_at, created_at')
      .eq('user_id', user.id);

    if (error) throw error;

    res.json({
      success: true,
      data: links,
    });
  })
);

// Start OAuth flow for a provider
router.post(
  '/:provider/link',
  [
    param('provider').isIn(['garmin', 'coros', 'strava']),
    body('redirectUri').isURL(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user } = req as AuthenticatedRequest;
    const { provider } = req.params;
    const { redirectUri } = req.body;

    requireEncryptionKey();
    requirePublicApiUrl();

    const oauthRedirectUri = `${config.publicApiUrl}/api/integrations/${provider}/callback`;

    // Generate signed state token for OAuth security
    const basePayload: any = {
      userId: user.id,
      provider,
      redirectUri,
      timestamp: Date.now(),
    };

    let authorizationUrl: string;

    switch (provider) {
      case 'garmin':
        if (!config.garmin.consumerKey) {
          throw new AppError(500, 'CONFIG_ERROR', 'Garmin integration not configured');
        }
        // Garmin OAuth 1.0a request token step
        const state = createSignedState(basePayload);
        const callbackWithState = `${oauthRedirectUri}?state=${encodeURIComponent(state)}`;
        const reqToken = await garminRequestToken({
          requestTokenUrl: config.garmin.requestTokenUrl,
          consumerKey: config.garmin.consumerKey!,
          consumerSecret: config.garmin.consumerSecret || '',
          callbackUrl: callbackWithState,
        });

        // Persist the request token secret so we can exchange it on callback.
        await supabaseAdmin.from('device_links').upsert(
          {
            user_id: user.id,
            provider: 'garmin',
            provider_user_id: reqToken.oauthToken, // request token
            status: 'pending',
            access_token_encrypted: encryptString(reqToken.oauthTokenSecret),
            scopes: ['read_activity', 'write_workout'],
          },
          { onConflict: 'user_id,provider' }
        );

        authorizationUrl = `${config.garmin.authorizeUrl}?oauth_token=${encodeURIComponent(
          reqToken.oauthToken
        )}`;
        break;

      case 'coros':
        if (!config.coros.clientId) {
          throw new AppError(500, 'CONFIG_ERROR', 'COROS integration not configured');
        }
        authorizationUrl = `${config.coros.authUrl}?client_id=${encodeURIComponent(
          config.coros.clientId
        )}&redirect_uri=${encodeURIComponent(oauthRedirectUri)}&response_type=code&state=${encodeURIComponent(
          createSignedState(basePayload)
        )}&scope=read_workout+write_workout`;
        break;

      case 'strava':
        if (!config.strava.clientId) {
          throw new AppError(500, 'CONFIG_ERROR', 'STRAVA integration not configured');
        }
        authorizationUrl = `${config.strava.authUrl}?client_id=${encodeURIComponent(
          config.strava.clientId
        )}&redirect_uri=${encodeURIComponent(oauthRedirectUri)}&response_type=code&state=${encodeURIComponent(
          createSignedState(basePayload)
        )}&scope=activity:read_all,activity:write`;
        break;

      default:
        throw new AppError(400, 'INVALID_PROVIDER', 'Unknown provider');
    }

    res.json({
      success: true,
      data: {
        authorizationUrl,
        // state is embedded for OAuth2; Garmin returns it separately
      },
    });
  })
);

// Unlink device
router.delete(
  '/:provider',
  [param('provider').isIn(['garmin', 'coros', 'strava', 'apple_health'])],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { provider } = req.params;

    const { error } = await supabase
      .from('device_links')
      .delete()
      .eq('user_id', user.id)
      .eq('provider', provider);

    if (error) throw error;

    res.json({
      success: true,
      message: `${provider} disconnected successfully`,
    });
  })
);

// Manual sync trigger
router.post(
  '/:provider/sync',
  [param('provider').isIn(['garmin', 'coros', 'strava'])],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { provider } = req.params;

    // Get device link
    const { data: link } = await supabase
      .from('device_links')
      .select('*')
      .eq('user_id', user.id)
      .eq('provider', provider)
      .single();

    if (!link || link.status !== 'active') {
      throw new AppError(400, 'NOT_LINKED', `${provider} is not linked`);
    }

    // In production, trigger actual sync with provider API
    // For now, just update last_sync_at

    await supabase
      .from('device_links')
      .update({ last_sync_at: new Date().toISOString() })
      .eq('id', link.id);

    res.json({
      success: true,
      message: 'Sync initiated',
    });
  })
);

// Export workout to device
router.post(
  '/:provider/export/:dayId',
  [
    param('provider').isIn(['garmin', 'coros']),
    param('dayId').isUUID(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { user, supabase } = req as AuthenticatedRequest;
    const { provider, dayId } = req.params;

    // Get plan day
    const { data: day } = await supabase
      .from('plan_days')
      .select('*, plans!inner(user_id)')
      .eq('id', dayId)
      .single();

    if (!day || day.plans.user_id !== user.id) {
      throw new AppError(404, 'NOT_FOUND', 'Workout not found');
    }

    // Get device link
    const { data: link } = await supabase
      .from('device_links')
      .select('*')
      .eq('user_id', user.id)
      .eq('provider', provider)
      .single();

    if (!link || link.status !== 'active') {
      throw new AppError(400, 'NOT_LINKED', `${provider} is not linked`);
    }

    // In production, call provider API to push workout
    // For now, just update export status

    const exportStatus = day.export_status || {};
    exportStatus[provider] = {
      exported: true,
      exportedAt: new Date().toISOString(),
    };

    await supabase
      .from('plan_days')
      .update({ export_status: exportStatus })
      .eq('id', dayId);

    res.json({
      success: true,
      message: `Workout exported to ${provider}`,
    });
  })
);

export { router as integrationsRouter };
