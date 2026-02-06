import crypto from 'crypto';

type OAuthParams = Record<string, string>;

function percentEncode(input: string): string {
  return encodeURIComponent(input)
    .replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

function buildBaseString(method: string, url: string, params: OAuthParams): string {
  const sorted = Object.keys(params)
    .sort()
    .map(k => `${percentEncode(k)}=${percentEncode(params[k])}`)
    .join('&');
  return `${method.toUpperCase()}&${percentEncode(url)}&${percentEncode(sorted)}`;
}

function buildAuthHeader(params: OAuthParams): string {
  const headerParams = Object.keys(params)
    .filter(k => k.startsWith('oauth_'))
    .sort()
    .map(k => `${percentEncode(k)}="${percentEncode(params[k])}"`)
    .join(', ');
  return `OAuth ${headerParams}`;
}

function signHmacSha1(baseString: string, consumerSecret: string, tokenSecret?: string): string {
  const key = `${percentEncode(consumerSecret)}&${percentEncode(tokenSecret || '')}`;
  return crypto.createHmac('sha1', key).update(baseString).digest('base64');
}

function parseFormEncoded(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  body.split('&').forEach(part => {
    const [k, v] = part.split('=');
    if (k) out[decodeURIComponent(k)] = decodeURIComponent(v || '');
  });
  return out;
}

function nonce(): string {
  return crypto.randomBytes(16).toString('hex');
}

export async function garminRequestToken(opts: {
  requestTokenUrl: string;
  consumerKey: string;
  consumerSecret: string;
  callbackUrl: string;
}): Promise<{ oauthToken: string; oauthTokenSecret: string }> {
  const url = opts.requestTokenUrl;
  const params: OAuthParams = {
    oauth_consumer_key: opts.consumerKey,
    oauth_nonce: nonce(),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_version: '1.0',
    oauth_callback: opts.callbackUrl,
  };

  const baseString = buildBaseString('POST', url, params);
  params.oauth_signature = signHmacSha1(baseString, opts.consumerSecret);

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: buildAuthHeader(params),
    },
  });
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`Garmin request_token failed: ${resp.status} ${text}`);
  }
  const parsed = parseFormEncoded(text);
  if (!parsed.oauth_token || !parsed.oauth_token_secret) {
    throw new Error(`Garmin request_token missing fields: ${text}`);
  }
  return { oauthToken: parsed.oauth_token, oauthTokenSecret: parsed.oauth_token_secret };
}

export async function garminAccessToken(opts: {
  accessTokenUrl: string;
  consumerKey: string;
  consumerSecret: string;
  oauthToken: string;
  oauthTokenSecret: string;
  oauthVerifier: string;
}): Promise<{ accessToken: string; accessTokenSecret: string }> {
  const url = opts.accessTokenUrl;
  const params: OAuthParams = {
    oauth_consumer_key: opts.consumerKey,
    oauth_token: opts.oauthToken,
    oauth_verifier: opts.oauthVerifier,
    oauth_nonce: nonce(),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_version: '1.0',
  };

  const baseString = buildBaseString('POST', url, params);
  params.oauth_signature = signHmacSha1(baseString, opts.consumerSecret, opts.oauthTokenSecret);

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: buildAuthHeader(params),
    },
  });
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`Garmin access_token failed: ${resp.status} ${text}`);
  }
  const parsed = parseFormEncoded(text);
  if (!parsed.oauth_token || !parsed.oauth_token_secret) {
    throw new Error(`Garmin access_token missing fields: ${text}`);
  }
  return { accessToken: parsed.oauth_token, accessTokenSecret: parsed.oauth_token_secret };
}


