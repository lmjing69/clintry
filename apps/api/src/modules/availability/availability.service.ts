import { db } from '../../core/db.js';
import { writeAudit } from '../../core/audit.js';
import { NotFoundError, UnprocessableError } from '../../core/errors.js';
import { assert } from '../../core/policy.js';
import type { Actor } from '../../core/policy.js';
import type { z } from 'zod';
import type {
  CreateAvailabilityRuleSchema,
  CreateAvailabilityExceptionSchema,
} from '@clintry/shared';
import { findLeaveConflicts } from './leave-conflict.service.js';

type CreateRuleBody = z.infer<typeof CreateAvailabilityRuleSchema>;
type CreateExceptionBody = z.infer<typeof CreateAvailabilityExceptionSchema>;

// ---------------------------------------------------------------------------
// Availability Rules
// ---------------------------------------------------------------------------

export async function listRules(doctorProfileId: string) {
  await ensureDoctorExists(doctorProfileId);
  return db.availabilityRule.findMany({
    where: { doctorProfileId },
    orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
  });
}

export async function createRule(
  doctorProfileId: string,
  body: CreateRuleBody,
  actor: Actor,
  ipAddress?: string,
) {
  await ensureDoctorExists(doctorProfileId);
  assertScheduleAccess(actor, doctorProfileId);

  return db.$transaction(async (tx) => {
    const rule = await tx.availabilityRule.create({
      data: {
        doctorProfileId,
        dayOfWeek: body.dayOfWeek,
        startTime: body.startTime,
        endTime: body.endTime,
        slotMinutes: body.slotMinutes,
        effectiveFrom: new Date(body.effectiveFrom),
        effectiveTo: body.effectiveTo ? new Date(body.effectiveTo) : null,
        locationId: body.locationId ?? null,
      },
    });

    await writeAudit(tx, { actor, ipAddress }, {
      action: 'availability_rule.created',
      entityType: 'AvailabilityRule',
      entityId: rule.id,
      after: {
        doctorProfileId,
        dayOfWeek: rule.dayOfWeek,
        startTime: rule.startTime,
        endTime: rule.endTime,
      },
    });

    return rule;
  });
}

export async function updateRule(
  doctorProfileId: string,
  ruleId: string,
  body: Partial<CreateRuleBody>,
  actor: Actor,
  ipAddress?: string,
) {
  const existing = await db.availabilityRule.findFirst({
    where: { id: ruleId, doctorProfileId },
  });
  if (!existing) throw new NotFoundError('Availability rule');
  assertScheduleAccess(actor, doctorProfileId);

  return db.$transaction(async (tx) => {
    const rule = await tx.availabilityRule.update({
      where: { id: ruleId },
      data: {
        dayOfWeek: body.dayOfWeek,
        startTime: body.startTime,
        endTime: body.endTime,
        slotMinutes: body.slotMinutes,
        effectiveFrom: body.effectiveFrom ? new Date(body.effectiveFrom) : undefined,
        effectiveTo: body.effectiveTo ? new Date(body.effectiveTo) : undefined,
        locationId: body.locationId ?? undefined,
      },
    });

    await writeAudit(tx, { actor, ipAddress }, {
      action: 'availability_rule.updated',
      entityType: 'AvailabilityRule',
      entityId: ruleId,
    });

    return rule;
  });
}

export async function deleteRule(
  doctorProfileId: string,
  ruleId: string,
  actor: Actor,
  ipAddress?: string,
) {
  const existing = await db.availabilityRule.findFirst({
    where: { id: ruleId, doctorProfileId },
  });
  if (!existing) throw new NotFoundError('Availability rule');
  assertScheduleAccess(actor, doctorProfileId);

  await db.$transaction(async (tx) => {
    await tx.availabilityRule.delete({ where: { id: ruleId } });
    await writeAudit(tx, { actor, ipAddress }, {
      action: 'availability_rule.deleted',
      entityType: 'AvailabilityRule',
      entityId: ruleId,
    });
  });
}

// ---------------------------------------------------------------------------
// Availability Exceptions
// ---------------------------------------------------------------------------

export async function listExceptions(doctorProfileId: string) {
  await ensureDoctorExists(doctorProfileId);
  return db.availabilityException.findMany({
    where: { doctorProfileId },
    orderBy: { startsAt: 'asc' },
  });
}

export interface CreateExceptionResult {
  exception: Awaited<ReturnType<typeof db.availabilityException.create>>;
  /**
   * SCHEDULED appointments that fall within this LEAVE window.
   * Never empty for EXTRA_SESSION — leave handling only.
   */
  conflicts: Awaited<ReturnType<typeof findLeaveConflicts>>;
}

export async function createException(
  doctorProfileId: string,
  body: CreateExceptionBody,
  actor: Actor,
  ipAddress?: string,
): Promise<CreateExceptionResult> {
  await ensureDoctorExists(doctorProfileId);
  assertScheduleAccess(actor, doctorProfileId);

  const startsAt = new Date(body.startsAt);
  const endsAt = new Date(body.endsAt);

  if (endsAt <= startsAt) {
    throw new UnprocessableError('VALIDATION_FAILED', 'endsAt must be after startsAt');
  }

  const exception = await db.$transaction(async (tx) => {
    const exc = await tx.availabilityException.create({
      data: {
        doctorProfileId,
        type: body.type,
        startsAt,
        endsAt,
        reason: body.reason ?? null,
        locationId: body.locationId ?? null,
      },
    });

    await writeAudit(tx, { actor, ipAddress }, {
      action: 'availability_exception.created',
      entityType: 'AvailabilityException',
      entityId: exc.id,
      after: { type: body.type, startsAt: startsAt.toISOString() },
    });

    return exc;
  });

  // Find conflicts AFTER committing the exception (never block on conflicts)
  const conflicts =
    body.type === 'LEAVE' ? await findLeaveConflicts(doctorProfileId, startsAt, endsAt) : [];

  return { exception, conflicts };
}

export async function deleteException(
  doctorProfileId: string,
  exceptionId: string,
  actor: Actor,
  ipAddress?: string,
) {
  const existing = await db.availabilityException.findFirst({
    where: { id: exceptionId, doctorProfileId },
  });
  if (!existing) throw new NotFoundError('Availability exception');
  assertScheduleAccess(actor, doctorProfileId);

  await db.$transaction(async (tx) => {
    await tx.availabilityException.delete({ where: { id: exceptionId } });
    await writeAudit(tx, { actor, ipAddress }, {
      action: 'availability_exception.deleted',
      entityType: 'AvailabilityException',
      entityId: exceptionId,
    });
  });
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

async function ensureDoctorExists(doctorProfileId: string) {
  const exists = await db.doctorProfile.findUnique({ where: { id: doctorProfileId } });
  if (!exists) throw new NotFoundError('Doctor');
}

/**
 * Check schedule access: admin can manage any schedule; doctor can only manage their own.
 */
function assertScheduleAccess(actor: Actor, doctorProfileId: string) {
  if (actor.role === 'DOCTOR') {
    assert(actor, 'schedule:update:own', { doctorProfileId });
  } else {
    assert(actor, 'schedule:update:any');
  }
}
