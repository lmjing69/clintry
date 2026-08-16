import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  RegisterPatientSchema,
  LoginSchema,
  MfaVerifySchema,
  MfaSetupCompleteSchema,
  ChangePasswordSchema,
  ClaimAccountSchema,
} from '@clintry/shared';
import { authenticate } from './auth.middleware.js';
import * as authService from './auth.service.js';
import { ValidationError } from '../../core/errors.js';
import { config } from '../../core/config.js';

export const authRouter = Router();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const COOKIE_NAME = 'refresh_token';

function setRefreshCookie(res: Response, token: string, ttlDays: number): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: 'strict',
    domain: config.COOKIE_DOMAIN,
    maxAge: ttlDays * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: 'strict',
    domain: config.COOKIE_DOMAIN,
    path: '/api/auth',
  });
}

function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Rate limiting — applied to auth endpoints only
// ---------------------------------------------------------------------------

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many login attempts. Try again later.' } },
});

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

/** POST /api/auth/register — patient self-registration */
authRouter.post('/register', async (req: Request, res: Response) => {
  const body = parseBody(RegisterPatientSchema, req.body);
  const tokens = await authService.registerPatient(body, req.ip);
  setRefreshCookie(res, tokens.refreshToken, config.REFRESH_TOKEN_TTL_DAYS);
  res.status(201).json({
    accessToken: tokens.accessToken,
    expiresInSeconds: tokens.expiresInSeconds,
  });
});

/** POST /api/auth/login */
authRouter.post('/login', loginLimiter, async (req: Request, res: Response) => {
  const body = parseBody(LoginSchema, req.body);
  const result = await authService.login(body, req.ip);

  if (result.tokens) {
    setRefreshCookie(res, result.tokens.refreshToken, config.REFRESH_TOKEN_TTL_DAYS);
    res.json({
      accessToken: result.tokens.accessToken,
      expiresInSeconds: result.tokens.expiresInSeconds,
    });
    return;
  }

  // Staff: MFA required
  res.status(401).json({
    error: {
      code: 'MFA_REQUIRED',
      message: 'A second factor is required.',
      mfaToken: result.mfaToken,
      mfaSetupRequired: result.mfaSetupRequired ?? false,
    },
  });
});

/** POST /api/auth/mfa/setup — initiate TOTP setup (staff first login) */
authRouter.post('/mfa/setup', async (req: Request, res: Response) => {
  const { mfaToken } = req.body as { mfaToken?: string };
  if (!mfaToken) {
    res.status(400).json({ error: { code: 'VALIDATION_FAILED', message: 'mfaToken required' } });
    return;
  }
  const data = await authService.initiateMfaSetup(mfaToken);
  res.json({ secret: data.secret, qrCodeDataUrl: data.qrCodeDataUrl, uri: data.uri });
});

/** POST /api/auth/mfa/setup/confirm — verify first TOTP, enable MFA */
authRouter.post('/mfa/setup/confirm', async (req: Request, res: Response) => {
  const { mfaToken } = req.body as { mfaToken?: string };
  if (!mfaToken) {
    res.status(400).json({ error: { code: 'VALIDATION_FAILED', message: 'mfaToken required' } });
    return;
  }
  const body = parseBody(MfaSetupCompleteSchema, req.body);
  const tokens = await authService.confirmMfaSetupFromToken(mfaToken, body, req.ip);
  setRefreshCookie(res, tokens.refreshToken, config.REFRESH_TOKEN_TTL_DAYS);
  res.json({ accessToken: tokens.accessToken, expiresInSeconds: tokens.expiresInSeconds });
});

/** POST /api/auth/mfa/verify — complete MFA step for staff login */
authRouter.post('/mfa/verify', loginLimiter, async (req: Request, res: Response) => {
  const body = parseBody(MfaVerifySchema, req.body);
  const tokens = await authService.verifyMfaLogin(body, req.ip);
  setRefreshCookie(res, tokens.refreshToken, config.REFRESH_TOKEN_TTL_DAYS);
  res.json({ accessToken: tokens.accessToken, expiresInSeconds: tokens.expiresInSeconds });
});

/** POST /api/auth/refresh — rotate refresh token */
authRouter.post('/refresh', async (req: Request, res: Response) => {
  const rawToken: string | undefined = req.cookies[COOKIE_NAME];
  if (!rawToken) {
    res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'No refresh token.' } });
    return;
  }
  const tokens = await authService.refreshAccessToken(rawToken, req.ip);
  setRefreshCookie(res, tokens.refreshToken, config.REFRESH_TOKEN_TTL_DAYS);
  res.json({ accessToken: tokens.accessToken, expiresInSeconds: tokens.expiresInSeconds });
});

/** POST /api/auth/logout */
authRouter.post('/logout', async (req: Request, res: Response) => {
  const rawToken: string | undefined = req.cookies[COOKIE_NAME];
  if (rawToken) await authService.logout(rawToken);
  clearRefreshCookie(res);
  res.status(204).send();
});

/** POST /api/auth/claim — patient claims front-desk account */
authRouter.post('/claim', async (req: Request, res: Response) => {
  const body = parseBody(ClaimAccountSchema, req.body);
  const tokens = await authService.claimAccount(body, req.ip);
  setRefreshCookie(res, tokens.refreshToken, config.REFRESH_TOKEN_TTL_DAYS);
  res.json({ accessToken: tokens.accessToken, expiresInSeconds: tokens.expiresInSeconds });
});

/** POST /api/auth/password — change own password (authenticated) */
authRouter.post('/password', authenticate, async (req: Request, res: Response) => {
  const body = parseBody(ChangePasswordSchema, req.body);
  await authService.changePassword(req.actor.userId, body, req.ip);
  clearRefreshCookie(res); // Force re-login after password change
  res.status(204).send();
});

/** GET /api/auth/me — current user info */
authRouter.get('/me', authenticate, async (req: Request, res: Response) => {
  const user = await import('../../core/db.js').then(({ db }) =>
    db.user.findUnique({
      where: { id: req.actor.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phoneE164: true,
        role: true,
        status: true,
        mfaEnabled: true,
        createdAt: true,
        patientProfile: { select: { id: true } },
        doctorProfile: { select: { id: true } },
      },
    }),
  );
  if (!user) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
    return;
  }
  res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phoneE164: user.phoneE164,
      role: user.role,
      status: user.status,
      mfaEnabled: user.mfaEnabled,
      createdAt: user.createdAt,
      patientProfileId: user.patientProfile?.id ?? null,
      doctorProfileId: user.doctorProfile?.id ?? null,
    },
  });
});
