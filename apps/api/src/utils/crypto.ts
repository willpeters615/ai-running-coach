import crypto from 'crypto';
import { config } from '../config/index.js';

const ALGO = 'aes-256-gcm' as const;

function getKeyBytes(): Buffer {
  const key = config.encryption.key;
  if (!key) {
    throw new Error('ENCRYPTION_KEY is required');
  }
  // Derive a fixed 32-byte key regardless of input length.
  return crypto.createHash('sha256').update(key, 'utf8').digest();
}

export function encryptString(plaintext: string): string {
  const key = getKeyBytes();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${ciphertext.toString('base64')}`;
}

export function decryptString(payload: string): string {
  const key = getKeyBytes();
  const [ivB64, tagB64, ctB64] = payload.split(':');
  if (!ivB64 || !tagB64 || !ctB64) {
    throw new Error('Invalid encrypted payload format');
  }
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(ctB64, 'base64');

  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString('utf8');
}


