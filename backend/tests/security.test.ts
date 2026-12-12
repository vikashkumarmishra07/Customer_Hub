import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptSensitive,
  encryptSensitive,
  generateCsrfToken,
  hashPassword,
  verifyCsrfToken,
  verifyHmacSha256,
  verifyPassword,
} from '../src/utils/crypto';
import { sanitizeSlug, sanitizeString } from '../src/utils/sanitize';
import crypto from 'crypto';

test('Argon2id password hashing and verification', async () => {
  const hash = await hashPassword('StrongPass@123');
  assert.ok(hash.startsWith('$argon2id$'), 'Expected argon2id hash prefix');
  assert.equal(await verifyPassword(hash, 'StrongPass@123'), true);
  assert.equal(await verifyPassword(hash, 'WrongPassword'), false);
});

test('AES-256-GCM encryption and decryption', () => {
  const secretPhone = '+919820112233';
  const encrypted = encryptSensitive(secretPhone);
  assert.notEqual(encrypted, secretPhone);
  assert.equal(encrypted.split(':').length, 3);
  const decrypted = decryptSensitive(encrypted);
  assert.equal(decrypted, secretPhone);
});

test('CSRF token generation and verification', () => {
  const token = generateCsrfToken();
  assert.equal(verifyCsrfToken(token), true);
  assert.equal(verifyCsrfToken(`${token}tampered`), false);
});

test('Razorpay HMAC-SHA256 signature verification', () => {
  const secret = 'test_secret_key';
  const payload = 'order_123|pay_456';
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  assert.equal(verifyHmacSha256(payload, sig, secret), true);
  assert.equal(verifyHmacSha256('order_123|pay_999', sig, secret), false);
});

test('Input sanitization strips scripts and normalizes slugs', () => {
  assert.equal(sanitizeString('<script>alert(1)</script>Hello <b>World</b>'), 'Hello World');
  assert.equal(sanitizeSlug('Aether Studio ANC Headphones!'), 'aether-studio-anc-headphones');
});
