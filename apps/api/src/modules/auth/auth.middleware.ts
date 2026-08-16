import type { Request, Response, NextFunction } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
const { verify } = jwt;
import { config } from '../../core/config.js';
import { UnauthenticatedError, ForbiddenError } from '../../core/errors.js';
import type { Actor } from '../../core/policy.js';
import type { Role } from '@clintry/shared';

// Augment Express Request so every route has `req.actor` typed.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      actor: Actor;
    }
  }
}

interface AccessTokenPayload extends JwtPayload {
  sub: string;
  role: Role;
  patientProfileId?: string | null;
  doctorProfileId?: string | null;
}

/**
 * Verifies the Authorization Bearer JWT and populates `req.actor`.
 * Throws UnauthenticatedError on any failure — the global error handler translates it to 401.
 */
export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    throw new UnauthenticatedError();
  }
  const token = auth.slice(7);
  try {
    const payload = verify(token, config.JWT_ACCESS_SECRET) as AccessTokenPayload;
    req.actor = {
      userId: payload.sub!,
      role: payload.role,
      patientProfileId: payload.patientProfileId ?? null,
      doctorProfileId: payload.doctorProfileId ?? null,
    };
    next();
  } catch {
    throw new UnauthenticatedError();
  }
}

/**
 * Must be used *after* `authenticate`.
 * Throws ForbiddenError if the actor's role is not in the allowed set.
 */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!roles.includes(req.actor.role)) {
      throw new ForbiddenError();
    }
    next();
  };
}
