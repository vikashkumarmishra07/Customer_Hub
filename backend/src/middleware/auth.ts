import { Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { hashToken } from '../utils/crypto';
import { forbidden, unauthorized } from '../utils/errors';

export const SESSION_COOKIE_NAME = 'ch_session';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  phoneLast4: string | null;
  isActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      sessionId?: string;
    }
  }
}

async function resolveSessionUser(req: Request): Promise<{ user: AuthenticatedUser; sessionId: string } | null> {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawToken || typeof rawToken !== 'string') {
    return null;
  }

  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          phoneLast4: true,
          isActive: true,
        },
      },
    },
  });

  if (!session) return null;

  if (session.expiresAt < new Date()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  if (!session.user.isActive) {
    return null;
  }

  return { user: session.user, sessionId: session.id };
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const resolved = await resolveSessionUser(req);
    if (resolved) {
      req.user = resolved.user;
      req.sessionId = resolved.sessionId;
    }
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const resolved = await resolveSessionUser(req);
    if (!resolved) {
      return next(unauthorized('Please sign in to continue'));
    }
    req.user = resolved.user;
    req.sessionId = resolved.sessionId;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(unauthorized('Authentication required'));
    }
    if (!roles.includes(req.user.role)) {
      return next(
        forbidden(
          `Access denied: requires ${roles.join(' or ')} role (signed in as ${req.user.role})`
        )
      );
    }
    next();
  };
}
