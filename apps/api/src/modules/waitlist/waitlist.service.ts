import { db } from '../../core/db.js';
import { writeAudit, type AuditContext } from '../../core/audit.js';
import { NotFoundError, ForbiddenError, UnprocessableError } from '../../core/errors.js';
import { assert, type Actor } from '../../core/policy.js';
import { scheduleNotification } from '../notifications/notification.service.js';
import * as bookingService from '../appointments/booking.service.js';
import type { Prisma } from '@prisma/client';
import type { z } from 'zod';
import type { JoinWaitlistSchema } from '@clintry/shared';
import { randomBytes } from 'crypto';

type JoinBody = z.infer<typeof JoinWaitlistSchema>;

/**
 * Join the waitlist for a desired doctor, department, and time window.
 */
export async function joinWaitlist(data: JoinBody, actor: Actor, ip?: string) {
  if (!actor.patientProfileId) {
    throw new ForbiddenError('Only registered patients can join the waitlist.');
  }

  const auditCtx: AuditContext = { actor, ipAddress: ip };

  const entry = await db.$transaction(async (tx) => {
    const created = await tx.waitlistEntry.create({
      data: {
        patientProfileId: actor.patientProfileId!,
        doctorProfileId: data.doctorId,
        departmentId: data.departmentId,
        desiredFrom: new Date(data.desiredFrom),
        desiredTo: new Date(data.desiredTo),
        status: 'WAITING',
      },
    });

    await writeAudit(tx, auditCtx, {
      action: 'waitlist.joined',
      entityType: 'WaitlistEntry',
      entityId: created.id,
      after: {
        doctorId: data.doctorId,
        desiredFrom: data.desiredFrom,
        desiredTo: data.desiredTo,
      },
    });

    return created;
  });

  return entry;
}

/**
 * Process waitlist on appointment cancellation inside transaction.
 * If a matching waitlist entry exists, offers the slot with a 15-min claim token.
 */
export async function processWaitlistOnCancellation(
  cancelledAppt: { doctorProfileId: string; departmentId: string; startsAt: Date; endsAt: Date },
  tx: Prisma.TransactionClient,
) {
  // Find top matching waiting entry
  const match = await tx.waitlistEntry.findFirst({
    where: {
      doctorProfileId: cancelledAppt.doctorProfileId,
      departmentId: cancelledAppt.departmentId,
      status: 'WAITING',
      desiredFrom: { lte: cancelledAppt.startsAt },
      desiredTo: { gte: cancelledAppt.endsAt },
    },
    orderBy: { createdAt: 'asc' },
    include: {
      patientProfile: { select: { userId: true } },
    },
  });

  if (!match) return null;

  const claimToken = randomBytes(16).toString('hex');
  const claimTokenExpiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  const updated = await tx.waitlistEntry.update({
    where: { id: match.id },
    data: {
      status: 'OFFERED',
      claimToken,
      claimTokenExpiresAt,
    },
  });

  // Schedule notification for the offered patient
  await scheduleNotification(
    {
      userId: match.patientProfile.userId,
      channel: 'IN_APP',
      template: 'WAITLIST_SLOT_OFFERED',
      payload: {
        waitlistEntryId: match.id,
        claimToken,
        startsAt: cancelledAppt.startsAt.toISOString(),
        expiresAt: claimTokenExpiresAt.toISOString(),
      },
      scheduledFor: new Date(),
      idempotencyKey: `waitlist_offer_${match.id}_${claimToken}`,
    },
    tx,
  );

  return updated;
}

/**
 * Claim an offered waitlist slot before token expiration.
 */
export async function claimWaitlistSlot(claimToken: string, actor: Actor, ip?: string) {
  if (!actor.patientProfileId) {
    throw new ForbiddenError('Only patient profiles can claim waitlist slots.');
  }

  const entry = await db.waitlistEntry.findUnique({
    where: { claimToken },
    include: {
      patientProfile: { select: { userId: true } },
    },
  });

  if (!entry) {
    throw new NotFoundError('WaitlistEntry');
  }

  if (actor.patientProfileId !== entry.patientProfileId) {
    throw new ForbiddenError('You can only claim waitlist slots offered to you.');
  }

  const now = new Date();
  if (entry.status !== 'OFFERED' || !entry.claimTokenExpiresAt || entry.claimTokenExpiresAt < now) {
    throw new UnprocessableError('SLOT_UNAVAILABLE', 'This slot offer has expired or is no longer valid.');
  }

  const auditCtx: AuditContext = { actor, ipAddress: ip };

  const result = await db.$transaction(async (tx) => {
    // Atomic conditional update: only succeeds if status is still 'OFFERED'.
    // A second concurrent claim attempt will update 0 rows → ClaimRaceError.
    const claimResult = await tx.waitlistEntry.updateMany({
      where: { id: entry.id, status: 'OFFERED' },
      data: { status: 'CLAIMED' },
    });

    if (claimResult.count === 0) {
      throw new UnprocessableError('SLOT_UNAVAILABLE', 'This slot offer was already claimed by another request.');
    }

    const appt = await bookingService.createAppointment(
      {
        patientProfileId: entry.patientProfileId,
        doctorProfileId: entry.doctorProfileId,
        departmentId: entry.departmentId,
        startsAt: entry.desiredFrom.toISOString(),
        endsAt: new Date(entry.desiredFrom.getTime() + 15 * 60 * 1000).toISOString(),
        source: 'SELF',
        notes: `Claimed from waitlist offer ${entry.id}`,
      },
      actor,
      ip,
    );

    await writeAudit(tx, auditCtx, {
      action: 'waitlist.claimed',
      entityType: 'WaitlistEntry',
      entityId: entry.id,
      after: { appointmentId: appt.id },
    });

    return appt;
  });

  return result;
}


/**
 * Cancel a waitlist entry.
 */
export async function cancelWaitlistEntry(id: string, actor: Actor, ip?: string) {
  const entry = await db.waitlistEntry.findUnique({
    where: { id },
  });

  if (!entry) {
    throw new NotFoundError('WaitlistEntry');
  }

  if (actor.role === 'PATIENT' && actor.patientProfileId !== entry.patientProfileId) {
    throw new ForbiddenError('You can only cancel your own waitlist entries.');
  }

  const auditCtx: AuditContext = { actor, ipAddress: ip };

  const updated = await db.$transaction(async (tx) => {
    const result = await tx.waitlistEntry.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });

    await writeAudit(tx, auditCtx, {
      action: 'waitlist.cancelled',
      entityType: 'WaitlistEntry',
      entityId: id,
    });

    return result;
  });

  return updated;
}

/**
 * Fetch patient's active waitlist entries.
 */
export async function getPatientWaitlistEntries(actor: Actor) {
  if (!actor.patientProfileId) {
    throw new ForbiddenError('Only patient profiles have waitlist entries.');
  }

  return await db.waitlistEntry.findMany({
    where: {
      patientProfileId: actor.patientProfileId,
      status: { in: ['WAITING', 'OFFERED'] },
    },
    orderBy: { createdAt: 'desc' },
  });
}

/**
 * Sweeper to expire stale offered tokens past their expiration time.
 */
export async function expireStaleWaitlistOffers(): Promise<number> {
  const now = new Date();
  const result = await db.waitlistEntry.updateMany({
    where: {
      status: 'OFFERED',
      claimTokenExpiresAt: { lt: now },
    },
    data: { status: 'EXPIRED' },
  });
  return result.count;
}
