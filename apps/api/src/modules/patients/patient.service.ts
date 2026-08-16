import { db } from '../../core/db.js';
import { writeAudit } from '../../core/audit.js';
import { NotFoundError, ForbiddenError } from '../../core/errors.js';
import { assert } from '../../core/policy.js';
import type { Actor } from '../../core/policy.js';
import type { z } from 'zod';
import type {
  UpdatePatientProfileSchema,
  PaginationSchema,
} from '@clintry/shared';
import type { BloodGroup } from '@prisma/client';

type UpdateBody = z.infer<typeof UpdatePatientProfileSchema>;
type Pagination = z.infer<typeof PaginationSchema>;

/**
 * Map shared-schema BloodGroup wire values (A+, A-, etc.) to Prisma enum keys.
 * Prisma uses @map() so the enum key (A_POS) ≠ the DB/wire value (A+).
 */
const BLOOD_GROUP_MAP: Record<string, BloodGroup> = {
  'A+':  'A_POS',
  'A-':  'A_NEG',
  'B+':  'B_POS',
  'B-':  'B_NEG',
  'AB+': 'AB_POS',
  'AB-': 'AB_NEG',
  'O+':  'O_POS',
  'O-':  'O_NEG',
} as const;

function mapBloodGroup(bg: string | undefined): BloodGroup | undefined {
  if (!bg) return undefined;
  return BLOOD_GROUP_MAP[bg];
}

const patientSelect = {
  id: true,
  mrn: true,
  dateOfBirth: true,
  gender: true,
  bloodGroup: true,
  address: true,
  allergies: true,
  emergencyContactName: true,
  emergencyContactPhone: true,
  claimedAt: true,
  createdAt: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      phoneE164: true,
      status: true,
    },
  },
} as const;

// ---------------------------------------------------------------------------
// Service functions
// ---------------------------------------------------------------------------

/** Get own patient profile (must be a PATIENT with a profile). */
export async function getOwnProfile(actor: Actor) {
  if (!actor.patientProfileId) throw new NotFoundError('Patient profile');
  const profile = await db.patientProfile.findUnique({
    where: { id: actor.patientProfileId },
    select: patientSelect,
  });
  if (!profile) throw new NotFoundError('Patient profile');
  return profile;
}

/** Get any patient profile — ADMIN or RECEPTIONIST only. */
export async function getPatientById(id: string, actor: Actor) {
  assert(actor, 'user:read:any');
  const profile = await db.patientProfile.findUnique({
    where: { id },
    select: patientSelect,
  });
  if (!profile) throw new NotFoundError('Patient');
  return profile;
}

/** List all patients (ADMIN/RECEPTIONIST only). */
export async function listPatients(pagination: Pagination, actor: Actor) {
  assert(actor, 'user:read:any');
  const { page, limit } = pagination;
  const [items, total] = await Promise.all([
    db.patientProfile.findMany({
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: patientSelect,
    }),
    db.patientProfile.count(),
  ]);
  return { items, total, page, limit };
}

/** Update own patient profile. */
export async function updateOwnProfile(body: UpdateBody, actor: Actor, ipAddress?: string) {
  if (!actor.patientProfileId) throw new NotFoundError('Patient profile');

  return db.$transaction(async (tx) => {
    const profile = await tx.patientProfile.update({
      where: { id: actor.patientProfileId! },
      data: {
        dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : undefined,
        gender: body.gender,
        bloodGroup: mapBloodGroup(body.bloodGroup),
        address: body.address,
        allergies: body.allergies,
        emergencyContactName: body.emergencyContactName,
        emergencyContactPhone: body.emergencyContactPhone,
      },
      select: patientSelect,
    });

    // Also update name on the User record if provided
    if (body.name) {
      await tx.user.update({
        where: { id: actor.userId },
        data: { name: body.name },
      });
    }

    await writeAudit(tx, { actor, ipAddress }, {
      action: 'patient_profile.updated',
      entityType: 'PatientProfile',
      entityId: actor.patientProfileId!,
    });

    return profile;
  });
}

/**
 * Front-desk creates a login-less patient record.
 * Returns userId + a claim token the receptionist can share with the patient.
 *
 * This delegates to auth.service to keep credential logic in one place.
 */
export { createFrontDeskPatient } from '../auth/auth.service.js';

/**
 * DPDP Act 2023 — Data Principal erasure request.
 *
 * Nullifies all identifying PII on the User and PatientProfile rows.
 * Clinical records (Consultation, Prescription, Appointment) are retained
 * with the patient profile ID still intact — deletion of clinical records
 * is a separate, legally-gated operation requiring the configured retention
 * period to have elapsed (PROJECT_PLAN.md open item #3).
 *
 * After erasure the patient account is no longer usable (email/phone cleared,
 * status set to DEACTIVATED). All refresh tokens are revoked.
 */
export async function requestErasure(actor: Actor, ipAddress?: string): Promise<void> {
  if (!actor.patientProfileId) throw new NotFoundError('Patient profile');

  await db.$transaction(async (tx) => {
    // Anonymise User row
    await tx.user.update({
      where: { id: actor.userId },
      data: {
        name: 'Deleted Patient',
        email: null,
        phoneE164: null,
        passwordHash: null,
        status: 'DEACTIVATED',
        mfaSecret: null,
        mfaEnabled: false,
      },
    });

    // Anonymise PatientProfile row — keep id so clinical records are linkable
    // for the retention period, but remove all identifying demographics.
    await tx.patientProfile.update({
      where: { id: actor.patientProfileId! },
      data: {
        dateOfBirth: new Date('1900-01-01'), // sentinel value
        gender: 'OTHER',                     // no inferrable value
        bloodGroup: null,
        address: null,
        allergies: null,
        emergencyContactName: null,
        emergencyContactPhone: null,
      },
    });

    // Revoke all active refresh tokens
    await tx.refreshToken.updateMany({
      where: { userId: actor.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    // Revoke all active consents (Consent is keyed by userId, not patientProfileId)
    await tx.consent.updateMany({
      where: { userId: actor.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await writeAudit(tx, { actor, ipAddress }, {
      action: 'patient.erasure_requested',
      entityType: 'User',
      entityId: actor.userId,
      after: {
        note: 'PII nullified per DPDP Act 2023 erasure request. Clinical records retained per MRC retention rules.',
      },
    });
  });
}

