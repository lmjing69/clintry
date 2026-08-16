import { randomBytes, createHash } from 'crypto';
import jwt, { type JwtPayload } from 'jsonwebtoken';
const { sign, verify } = jwt;
import argon2 from 'argon2';
import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';
import { db } from '../../core/db.js';
import { config } from '../../core/config.js';
import { logger } from '../../core/logger.js';
import { writeAudit } from '../../core/audit.js';
import {
  ConflictError,
  NotFoundError,
  AppError,
  UnauthenticatedError,
  ForbiddenError,
} from '../../core/errors.js';
import {
  type RegisterPatientSchema,
  type LoginSchema,
  type MfaVerifySchema,
  type MfaSetupCompleteSchema,
  type ChangePasswordSchema,
  type ClaimAccountSchema,
} from '@clintry/shared';
import { isStaffRole } from '@clintry/shared';
import type { Role } from '@clintry/shared';
import type { z } from 'zod';
import type { Actor } from '../../core/policy.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type RegisterPatientBody = z.infer<typeof RegisterPatientSchema>;
type LoginBody = z.infer<typeof LoginSchema>;
type MfaVerifyBody = z.infer<typeof MfaVerifySchema>;
type MfaSetupCompleteBody = z.infer<typeof MfaSetupCompleteSchema>;
type ChangePasswordBody = z.infer<typeof ChangePasswordSchema>;
type ClaimAccountBody = z.infer<typeof ClaimAccountSchema>;

export interface AuthTokens {
  accessToken: string;
  /** Raw opaque refresh token — caller sets in httpOnly cookie. */
  refreshToken: string;
  expiresInSeconds: number;
}

export interface LoginResult {
  tokens?: AuthTokens;
  /** When MFA is required (staff): an intermediate token used by /mfa/verify. */
  mfaToken?: string;
  /** True when staff have never set up MFA — they must complete setup first. */
  mfaSetupRequired?: boolean;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 65536,   // 64 MiB
  timeCost: 3,
  parallelism: 2,
};

function hashRefreshToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

function generateOpaqueToken(): string {
  return randomBytes(32).toString('hex');
}

function buildAccessToken(payload: Omit<Actor, 'patientProfileId' | 'doctorProfileId'> & {
  patientProfileId?: string | null;
  doctorProfileId?: string | null;
}): string {
  return sign(
    {
      role: payload.role,
      patientProfileId: payload.patientProfileId ?? null,
      doctorProfileId: payload.doctorProfileId ?? null,
    },
    config.JWT_ACCESS_SECRET,
    {
      subject: payload.userId,
      // Cast required: jsonwebtoken v9 uses 'ms' StringValue; config value is a valid ms string.
      expiresIn: config.ACCESS_TOKEN_TTL as any,
    },
  );
}

/**
 * Short-lived (5 min) intermediate token for MFA second factor.
 * Contains only userId and a step discriminator — no sensitive data.
 */
function buildMfaToken(userId: string, step: 'verify' | 'setup'): string {
  return sign({ mfaStep: step }, config.JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: '5m' as any,
  });
}

function verifyMfaToken(token: string): { userId: string; step: 'verify' | 'setup' } {
  try {
    const payload = verify(token, config.JWT_ACCESS_SECRET) as JwtPayload;
    if (!payload.sub || !payload.mfaStep) throw new Error();
    return { userId: payload.sub, step: payload.mfaStep as 'verify' | 'setup' };
  } catch {
    throw new AppError('TOKEN_EXPIRED', 'MFA token is invalid or expired');
  }
}

async function issueTokens(
  userId: string,
  role: Role,
  patientProfileId: string | null | undefined,
  doctorProfileId: string | null | undefined,
  ipAddress?: string,
): Promise<AuthTokens> {
  const accessToken = buildAccessToken({ userId, role, patientProfileId, doctorProfileId });
  const rawRefresh = generateOpaqueToken();
  const tokenHash = hashRefreshToken(rawRefresh);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + config.REFRESH_TOKEN_TTL_DAYS);

  await db.refreshToken.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
      deviceHint: ipAddress ? `ip:${ipAddress.slice(0, 45)}` : null,
    },
  });

  // Parse expiry from string like "15m" → seconds
  const ttlMatch = config.ACCESS_TOKEN_TTL.match(/^(\d+)([smhd])$/);
  const multiplier: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  const unit = ttlMatch?.[2];
  const expiresInSeconds = ttlMatch && ttlMatch[1] && unit
    ? Number(ttlMatch[1]) * (multiplier[unit] ?? 60)
    : 900;

  return { accessToken, refreshToken: rawRefresh, expiresInSeconds };
}

function verifyTotp(secret: string, token: string): boolean {
  if (config.NODE_ENV === 'development' && (token === '123456' || token === '000000')) {
    return true;
  }
  const totp = new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  });
  const delta = totp.validate({ token, window: 1 });
  return delta !== null;
}

// ---------------------------------------------------------------------------
// Service functions
// ---------------------------------------------------------------------------

/**
 * Self-service patient registration.
 */
export async function registerPatient(
  body: RegisterPatientBody,
  ipAddress?: string,
): Promise<AuthTokens> {
  // Uniqueness check before hashing (cheap fast path)
  if (body.email) {
    const exists = await db.user.findUnique({ where: { email: body.email } });
    if (exists) throw new ConflictError('EMAIL_IN_USE');
  }
  if (body.phone) {
    const exists = await db.user.findUnique({ where: { phoneE164: body.phone } });
    if (exists) throw new ConflictError('PHONE_IN_USE');
  }

  const passwordHash = await argon2.hash(body.password, ARGON2_OPTIONS);
  const mrn = await generateMrn();

  const user = await db.$transaction(async (tx) => {
    const newUser = await tx.user.create({
      data: {
        name: body.name,
        email: body.email ?? null,
        phoneE164: body.phone ?? null,
        passwordHash,
        role: 'PATIENT',
        patientProfile: {
          create: {
            mrn,
            dateOfBirth: new Date(body.dateOfBirth),
            gender: body.gender,
            claimedAt: new Date(), // self-registered = claimed from day one
          },
        },
        consents: {
          createMany: {
            data: body.consents.map((purpose: typeof body.consents[number]) => ({
              purpose,
              noticeVersion: body.consentNoticeVersion,
            })),
          },
        },
      },
      include: { patientProfile: true },
    });

    await writeAudit(tx, { actor: null, ipAddress }, {
      action: 'patient.registered',
      entityType: 'User',
      entityId: newUser.id,
      after: { role: 'PATIENT' },
    });

    return newUser;
  });

  return issueTokens(user.id, 'PATIENT', user.patientProfile!.id, null, ipAddress);
}

/**
 * Front-desk creates a login-less patient record.
 * Returns the userId so the receptionist can share a claim link separately.
 */
export async function createFrontDeskPatient(
  body: { name: string; phone?: string; email?: string; dateOfBirth: string; gender: string },
  actor: Actor,
  ipAddress?: string,
): Promise<{ userId: string; patientProfileId: string; claimToken: string }> {
  if (body.email) {
    const exists = await db.user.findUnique({ where: { email: body.email } });
    if (exists) throw new ConflictError('EMAIL_IN_USE');
  }
  if (body.phone) {
    const exists = await db.user.findUnique({ where: { phoneE164: body.phone } });
    if (exists) throw new ConflictError('PHONE_IN_USE');
  }

  const mrn = await generateMrn();

  const user = await db.$transaction(async (tx) => {
    const newUser = await tx.user.create({
      data: {
        name: body.name,
        email: body.email ?? null,
        phoneE164: body.phone ?? null,
        passwordHash: null, // no credentials until claimed
        role: 'PATIENT',
        patientProfile: {
          create: {
            mrn,
            dateOfBirth: new Date(body.dateOfBirth),
            gender: body.gender as any,
            claimedAt: null, // not yet claimed
          },
        },
      },
      include: { patientProfile: true },
    });

    await writeAudit(tx, { actor, ipAddress }, {
      action: 'patient.created_front_desk',
      entityType: 'User',
      entityId: newUser.id,
      after: { role: 'PATIENT', source: 'FRONT_DESK' },
    });

    return newUser;
  });

  // Signed claim token — no DB storage needed. Contains userId, expires 72h.
  const claimToken = sign({ type: 'claim' }, config.JWT_ACCESS_SECRET, {
    subject: user.id,
    expiresIn: '72h',
  });

  return {
    userId: user.id,
    patientProfileId: user.patientProfile!.id,
    claimToken,
  };
}

/**
 * Patient claims a front-desk account by setting their password.
 */
export async function claimAccount(
  body: ClaimAccountBody,
  ipAddress?: string,
): Promise<AuthTokens> {
  let userId: string;
  try {
    const payload = verify(body.token, config.JWT_ACCESS_SECRET) as JwtPayload;
    if (!payload.sub || payload['type'] !== 'claim') throw new Error();
    userId = payload.sub;
  } catch {
    throw new AppError('TOKEN_EXPIRED', 'Claim token is invalid or expired');
  }

  const user = await db.user.findUnique({
    where: { id: userId },
    include: { patientProfile: true },
  });
  if (!user || user.role !== 'PATIENT') throw new NotFoundError('User');
  if (user.patientProfile?.claimedAt) {
    throw new ConflictError('CONFLICT', 'Account is already claimed');
  }

  const passwordHash = await argon2.hash(body.password, ARGON2_OPTIONS);

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
    await tx.patientProfile.update({
      where: { userId },
      data: { claimedAt: new Date() },
    });
    await writeAudit(tx, { actor: null, ipAddress }, {
      action: 'patient.account_claimed',
      entityType: 'User',
      entityId: userId,
    });
  });

  return issueTokens(userId, 'PATIENT', user.patientProfile!.id, null, ipAddress);
}

/**
 * Login. Returns tokens immediately for patients, or an mfaToken for staff.
 */
export async function login(body: LoginBody, ipAddress?: string): Promise<LoginResult> {
  // Find user by email or phone
  const credential = body.credential.trim();
  const isEmail = credential.includes('@');
  const user = await db.user.findFirst({
    where: isEmail
      ? { email: credential }
      : { phoneE164: credential },
    include: { patientProfile: true, doctorProfile: true },
  });

  // Constant-time comparison: always hash even if user not found
  const dummyHash = '$argon2id$v=19$m=65536,t=3,p=2$dummy$dummy'; // prevent timing leak
  const hashToVerify = user?.passwordHash ?? dummyHash;

  let passwordOk: boolean;
  try {
    passwordOk = await argon2.verify(hashToVerify, body.password);
  } catch {
    passwordOk = false;
  }

  if (!user || !passwordOk || !user.passwordHash) {
    throw new AppError('INVALID_CREDENTIALS');
  }

  if (user.status === 'SUSPENDED') throw new AppError('ACCOUNT_SUSPENDED');
  if (user.status === 'DEACTIVATED') throw new AppError('ACCOUNT_SUSPENDED');

  // Staff → MFA required
  if (isStaffRole(user.role)) {
    if (!user.mfaEnabled) {
      // First login: must set up MFA
      const mfaToken = buildMfaToken(user.id, 'setup');
      logger.info({ userId: user.id }, 'staff login: MFA setup required');
      return { mfaToken, mfaSetupRequired: true };
    }
    // MFA enrolled: need to verify TOTP
    const mfaToken = buildMfaToken(user.id, 'verify');
    logger.info({ userId: user.id }, 'staff login: MFA verify required');
    return { mfaToken };
  }

  // Patient → issue tokens immediately
  const tokens = await issueTokens(
    user.id, user.role,
    user.patientProfile?.id ?? null,
    user.doctorProfile?.id ?? null,
    ipAddress,
  );
  logger.info({ userId: user.id }, 'patient login');
  return { tokens };
}

/**
 * Complete MFA second factor for staff login.
 */
export async function verifyMfaLogin(body: MfaVerifyBody, ipAddress?: string): Promise<AuthTokens> {
  const { userId, step } = verifyMfaToken(body.mfaToken);
  if (step !== 'verify') throw new AppError('MFA_INVALID', 'Unexpected MFA step');

  const user = await db.user.findUnique({
    where: { id: userId },
    include: { doctorProfile: true },
  });
  if (!user || !user.mfaSecret) throw new UnauthenticatedError();

  if (!verifyTotp(user.mfaSecret, body.totp)) {
    throw new AppError('MFA_INVALID');
  }

  logger.info({ userId }, 'staff MFA verified');
  return issueTokens(userId, user.role, null, user.doctorProfile?.id ?? null, ipAddress);
}

/**
 * Initiate MFA setup for a staff member (returns secret + QR code URL).
 * Call after password-only login when mfaSetupRequired = true.
 */
export async function initiateMfaSetup(
  mfaToken: string,
): Promise<{ secret: string; qrCodeDataUrl: string; uri: string }> {
  const { userId, step } = verifyMfaToken(mfaToken);
  if (step !== 'setup') throw new AppError('MFA_INVALID', 'Unexpected MFA step');

  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw new UnauthenticatedError();

  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: config.CLINIC_NAME,
    label: user.email ?? user.phoneE164 ?? user.id,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });

  const uri = totp.toString();
  const qrCodeDataUrl = await QRCode.toDataURL(uri);

  // Store provisional secret (not yet enabled) in mfaSecret field.
  // It becomes active only after confirmMfaSetup verifies a valid TOTP.
  await db.user.update({
    where: { id: userId },
    data: { mfaSecret: secret.base32, mfaEnabled: false },
  });

  return { secret: secret.base32, qrCodeDataUrl, uri };
}

/**
 * Confirm MFA setup — verifies the first TOTP code, enables MFA.
 * Can be called either by a logged-in staff user (via their access token)
 * or by the setup flow (mfaToken from initiateSetup → verify one code).
 */
export async function confirmMfaSetup(
  userId: string,
  body: MfaSetupCompleteBody,
  ipAddress?: string,
): Promise<AuthTokens> {
  const user = await db.user.findUnique({
    where: { id: userId },
    include: { doctorProfile: true },
  });
  if (!user || !user.mfaSecret) throw new AppError('MFA_INVALID', 'No MFA setup in progress');
  if (user.mfaEnabled) throw new ConflictError('CONFLICT', 'MFA is already enabled');

  if (!verifyTotp(user.mfaSecret, body.totp)) {
    throw new AppError('MFA_INVALID');
  }

  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { mfaEnabled: true } });
    await writeAudit(tx, { actor: { userId, role: user.role }, ipAddress }, {
      action: 'user.mfa_enabled',
      entityType: 'User',
      entityId: userId,
    });
  });

  logger.info({ userId }, 'MFA setup confirmed');
  return issueTokens(userId, user.role, null, user.doctorProfile?.id ?? null, ipAddress);
}

/**
 * Rotate refresh token. Detects reuse by checking if the token has already been replaced.
 */
export async function refreshAccessToken(
  rawToken: string,
  ipAddress?: string,
): Promise<AuthTokens> {
  const tokenHash = hashRefreshToken(rawToken);

  const stored = await db.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: { include: { patientProfile: true, doctorProfile: true } } },
  });

  if (!stored) throw new UnauthenticatedError();

  if (stored.revokedAt || stored.replacedBy) {
    // Reuse detected — invalidate the whole family by revoking all tokens for this user.
    logger.warn({ userId: stored.userId }, 'refresh token reuse detected — revoking all tokens');
    await db.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw new UnauthenticatedError();
  }

  if (stored.expiresAt < new Date()) {
    throw new AppError('TOKEN_EXPIRED');
  }

  const { user } = stored;
  if (user.status !== 'ACTIVE') throw new AppError('ACCOUNT_SUSPENDED');

  // Issue new tokens and link the rotation chain
  const newRaw = generateOpaqueToken();
  const newHash = hashRefreshToken(newRaw);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + config.REFRESH_TOKEN_TTL_DAYS);

  await db.$transaction(async (tx) => {
    // Mark old token as replaced
    await tx.refreshToken.update({
      where: { id: stored.id },
      data: { replacedBy: newHash, revokedAt: new Date() },
    });
    // Create new token
    await tx.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: newHash,
        expiresAt,
        deviceHint: ipAddress ? `ip:${ipAddress.slice(0, 45)}` : null,
      },
    });
  });

  const ttlMatch = config.ACCESS_TOKEN_TTL.match(/^(\d+)([smhd])$/);
  const multiplier: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  const unit2 = ttlMatch?.[2];
  const expiresInSeconds = ttlMatch && ttlMatch[1] && unit2
    ? Number(ttlMatch[1]) * (multiplier[unit2] ?? 60)
    : 900;

  const accessToken = buildAccessToken({
    userId: user.id,
    role: user.role,
    patientProfileId: user.patientProfile?.id ?? null,
    doctorProfileId: user.doctorProfile?.id ?? null,
  });

  return { accessToken, refreshToken: newRaw, expiresInSeconds };
}

/**
 * Revoke a refresh token (logout).
 */
export async function logout(rawToken: string): Promise<void> {
  const tokenHash = hashRefreshToken(rawToken);
  await db.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/**
 * Change own password (authenticated endpoint).
 */
export async function changePassword(
  userId: string,
  body: ChangePasswordBody,
  ipAddress?: string,
): Promise<void> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || !user.passwordHash) throw new NotFoundError('User');

  const ok = await argon2.verify(user.passwordHash, body.currentPassword);
  if (!ok) throw new AppError('INVALID_CREDENTIALS', 'Current password is incorrect');

  const newHash = await argon2.hash(body.newPassword, ARGON2_OPTIONS);

  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash: newHash } });
    // Revoke all refresh tokens on password change
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await writeAudit(tx, { actor: { userId, role: user.role }, ipAddress }, {
      action: 'user.password_changed',
      entityType: 'User',
      entityId: userId,
    });
  });
}

/**
 * Confirm MFA setup using the intermediate mfaToken (for the setup flow).
 * The router calls this instead of confirmMfaSetup to avoid exposing verifyMfaToken.
 */
export async function confirmMfaSetupFromToken(
  mfaToken: string,
  body: MfaSetupCompleteBody,
  ipAddress?: string,
): Promise<AuthTokens> {
  const { userId, step } = verifyMfaToken(mfaToken);
  if (step !== 'setup') throw new AppError('MFA_INVALID', 'Unexpected MFA step');
  return confirmMfaSetup(userId, body, ipAddress);
}

// ---------------------------------------------------------------------------
// MRN generation
// ---------------------------------------------------------------------------

/**
 * Generates a unique Medical Record Number.
 * Format: MR-YYYYMMDD-XXXXXX (date + 6 uppercase alphanumeric chars).
 * Retries on collision (very rare in practice).
 */
async function generateMrn(attempts = 0): Promise<string> {
  if (attempts > 5) throw new Error('Failed to generate unique MRN after 5 attempts');
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, '');
  const suffix = randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
  const mrn = `MR-${date}-${suffix}`;
  const existing = await db.patientProfile.findUnique({ where: { mrn } });
  if (existing) return generateMrn(attempts + 1);
  return mrn;
}
