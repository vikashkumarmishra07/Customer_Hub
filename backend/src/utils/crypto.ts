import crypto from 'crypto';
import argon2 from 'argon2';
import { env } from '../config/env';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const KEY_BUFFER = Buffer.from(env.ENCRYPTION_KEY, 'hex');

/**
 * Hash a password using Argon2id with strong OWASP-aligned parameters.
 */
export async function hashPassword(plainText: string): Promise<string> {
  return argon2.hash(plainText, {
    type: argon2.argon2id,
    memoryCost: 65536, // 64 MiB
    timeCost: 3,
    parallelism: 1,
  });
}

/**
 * Verify a plain-text password against an Argon2id hash.
 */
export async function verifyPassword(hash: string, plainText: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plainText);
  } catch {
    return false;
  }
}

/**
 * Encrypt sensitive text using AES-256-GCM (authenticated encryption).
 * Output format: ivHex:authTagHex:cipherHex
 */
export function encryptSensitive(plainText: string): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY_BUFFER, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypt text encrypted with encryptSensitive.
 */
export function decryptSensitive(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format');
  }
  const [ivHex, tagHex, cipherHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(tagHex, 'hex');
  const encrypted = Buffer.from(cipherHex, 'hex');

  const decipher = crypto.createDecipheriv(ALGORITHM, KEY_BUFFER, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Generate a cryptographically secure random token (hex) and its SHA-256 hash.
 */
export function generateOpaqueToken(bytes = 32): { raw: string; hash: string } {
  const raw = crypto.randomBytes(bytes).toString('hex');
  const hash = hashToken(raw);
  return { raw, hash };
}

/**
 * Hash an opaque token using HMAC-SHA256 keyed with SESSION_SECRET.
 */
export function hashToken(rawToken: string): string {
  return crypto.createHmac('sha256', env.SESSION_SECRET).update(rawToken).digest('hex');
}

/**
 * Constant-time HMAC-SHA256 verification for Razorpay signatures & webhooks.
 */
export function verifyHmacSha256(payload: string, expectedSignature: string, secret: string): boolean {
  const digest = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const a = Buffer.from(digest, 'utf8');
  const b = Buffer.from(expectedSignature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Generate and verify CSRF double-submit token bound to session/secret.
 */
export function generateCsrfToken(): string {
  const nonce = crypto.randomBytes(24).toString('hex');
  const sig = crypto.createHmac('sha256', env.CSRF_SECRET).update(nonce).digest('hex');
  return `${nonce}.${sig}`;
}

export function verifyCsrfToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  if (!nonce || !sig) return false;
  const expected = crypto.createHmac('sha256', env.CSRF_SECRET).update(nonce).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(sig, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
