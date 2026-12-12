import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/prisma';
import { cookieSameSite, env, isProduction } from '../config/env';
import {
  encryptSensitive,
  generateCsrfToken,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../utils/crypto';
import { AppError, unauthorized } from '../utils/errors';
import { SESSION_COOKIE_NAME } from '../middleware/auth';
import { CSRF_COOKIE_NAME } from '../middleware/csrf';
import { sendPasswordResetEmail } from '../services/email.service';
import { emitAdminEvent } from '../services/events.service';

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getBaseCookieOptions() {
  const secureFlag = env.COOKIE_SECURE || isProduction || cookieSameSite === 'none';
  return {
    secure: secureFlag,
    sameSite: cookieSameSite,
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

function setAuthCookies(res: Response, sessionToken: string, csrfToken: string) {
  const baseOptions = getBaseCookieOptions();
  res.cookie(SESSION_COOKIE_NAME, sessionToken, {
    ...baseOptions,
    httpOnly: true,
    maxAge: SESSION_TTL_MS,
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...baseOptions,
    httpOnly: false, // Readable by frontend JS to send in X-CSRF-Token header
    maxAge: SESSION_TTL_MS,
  });
}

export async function getCsrfToken(_req: Request, res: Response): Promise<void> {
  const csrfToken = generateCsrfToken();
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...getBaseCookieOptions(),
    httpOnly: false,
    maxAge: SESSION_TTL_MS,
  });
  res.json({ success: true, data: { csrfToken } });
}

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, email, password, phone } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return next(new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS'));
    }

    const passwordHash = await hashPassword(password);
    const digits = phone ? phone.replace(/\D/g, '') : '';
    const phoneEncrypted = phone ? encryptSensitive(phone.replace(/\s+/g, '')) : null;
    const phoneLast4 = digits.length >= 4 ? digits.slice(-4) : null;

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: 'CUSTOMER',
        phoneEncrypted,
        phoneLast4,
        cart: { create: {} },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phoneLast4: true,
        createdAt: true,
      },
    });

    const { raw, hash } = generateOpaqueToken();
    await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: hash,
        userAgent: req.headers['user-agent']?.slice(0, 255),
        ipAddress: req.ip,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      },
    });

    const csrfToken = generateCsrfToken();
    setAuthCookies(res, raw, csrfToken);

    emitAdminEvent('NEW_CUSTOMER', { id: user.id, name: user.name, email: user.email });

    res.status(201).json({
      success: true,
      data: { user, csrfToken },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return next(new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS'));
    }

    if (!user.isActive) {
      return next(new AppError('This account has been deactivated. Contact support.', 403, 'ACCOUNT_DISABLED'));
    }

    const valid = await verifyPassword(user.passwordHash, password);
    if (!valid) {
      return next(new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS'));
    }

    const { raw, hash } = generateOpaqueToken();
    await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: hash,
        userAgent: req.headers['user-agent']?.slice(0, 255),
        ipAddress: req.ip,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      },
    });

    const csrfToken = generateCsrfToken();
    setAuthCookies(res, raw, csrfToken);

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          phoneLast4: user.phoneLast4,
        },
        csrfToken,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (rawToken && typeof rawToken === 'string') {
      await prisma.session.deleteMany({ where: { tokenHash: hashToken(rawToken) } });
    }

    const clearOptions = getBaseCookieOptions();
    res.clearCookie(SESSION_COOKIE_NAME, { ...clearOptions, httpOnly: true });
    res.clearCookie(CSRF_COOKIE_NAME, { ...clearOptions, httpOnly: false });
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!req.user) {
    return next(unauthorized());
  }
  res.json({ success: true, data: { user: req.user } });
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });

    // Always return generic success to prevent user enumeration
    if (user && user.isActive) {
      const { raw, hash } = generateOpaqueToken(32);
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hash,
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      });
      const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${raw}`;
      await sendPasswordResetEmail(user.email, resetUrl);
    }

    res.json({
      success: true,
      message: 'If an account exists for that email, password reset instructions have been sent.',
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { token, password } = req.body;
    const tokenHash = hashToken(token);

    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      return next(new AppError('Reset token is invalid or has expired', 400, 'INVALID_RESET_TOKEN'));
    }

    const passwordHash = await hashPassword(password);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      // Revoke all active sessions on password reset
      prisma.session.deleteMany({ where: { userId: record.userId } }),
    ]);

    res.json({ success: true, message: 'Password has been reset successfully. Please sign in.' });
  } catch (err) {
    next(err);
  }
}
