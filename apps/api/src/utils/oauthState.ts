import crypto from 'crypto';
import { config } from '../config/index.js';

export type OAuthStatePayload = Record<string, any>;

function b64urlEncode(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function b64urlDecode(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return Buffer.from(padded, 'base64');
}

function getHmacKey(): Buffer {
  if (!config.encryption.key) {
    throw new Error('ENCRYPTION_KEY is required');
  }
  return crypto.createHash('sha256').update(config.encryption.key, 'utf8').digest();
}

export function createSignedState(payload: OAuthStatePayload): string {
  const json = Buffer.from(JSON.stringify(payload), 'utf8');
  const body = b64urlEncode(json);
  const sig = crypto.createHmac('sha256', getHmacKey()).update(body).digest();
  return `${body}.${b64urlEncode(sig)}`;
}

export function verifySignedState(state: string): OAuthStatePayload {
  const [body, sig] = state.split('.');
  if (!body || !sig) throw new Error('Invalid state');

  const expected = crypto.createHmac('sha256', getHmacKey()).update(body).digest();
  const provided = b64urlDecode(sig);
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    throw new Error('Invalid state signature');
  }

  const json = b64urlDecode(body).toString('utf8');
  return JSON.parse(json);
}


