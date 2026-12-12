import { Request, Response, NextFunction } from 'express';
import { allowedOrigins } from '../config/env';
import { verifyCsrfToken } from '../utils/crypto';
import { AppError } from '../utils/errors';

export const CSRF_COOKIE_NAME = 'ch_csrf';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Webhook endpoints use provider HMAC signature verification instead of browser CSRF tokens
const CSRF_EXEMPT_PATHS = new Set(['/api/payments/webhook', '/api/health']);

export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  if (CSRF_EXEMPT_PATHS.has(req.path) || CSRF_EXEMPT_PATHS.has(req.originalUrl.split('?')[0])) {
    return next();
  }

  // Verify Origin / Referer if present in browser requests
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.includes(origin)) {
    return next(new AppError('Invalid request origin', 403, 'CSRF_ORIGIN_MISMATCH'));
  }

  const headerToken = req.headers['x-csrf-token'];
  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];

  if (
    typeof headerToken !== 'string' ||
    typeof cookieToken !== 'string' ||
    headerToken !== cookieToken ||
    !verifyCsrfToken(headerToken)
  ) {
    return next(new AppError('Invalid or missing CSRF token', 403, 'CSRF_INVALID'));
  }

  next();
}
