import { db } from '../../core/db.js';
import { writeAudit } from '../../core/audit.js';
import {
  NotFoundError,
  ConflictError,
  SlotTakenError,
  UnprocessableError,
  ForbiddenError,
} from '../../core/errors.js';
import { assert, can, type Actor } from '../../core/policy.js';
import { config } from '../../core/config.js';
import { assertTransition } from './state-machine.js';
import { scheduleNotification, cancelNotificationByIdempotencyKey } from '../notifications/notification.service.js';
import { processWaitlistOnCancellation } from '../waitlist/waitlist.service.js';
import type { Prisma, AppointmentStatus, BookingSource } from '@prisma/client';
import type { z } from 'zod';
import type {
  CreateAppointmentSchema,
  CancelAppointmentSchema,
  RescheduleAppointmentSchema,
  AppointmentQuerySchema,
} from '@clintry/shared';

type CreateBody = z.infer<typeof CreateAppointmentSchema>;
type CancelBody = z.infer<typeof CancelAppointmentSchema>;
type RescheduleBody = z.infer<typeof RescheduleAppointmentSchema>;
type Query = z.infer<typeof AppointmentQuerySchema>;

const appointmentSelect = {
  id: true,
  patientProfileId: true,
  doctorProfileId: true,
  departmentId: true,
  locationId: true,
  startsAt: true,
  endsAt: true,
  status: true,
  source: true,
  bookedByUserId: true,
  rescheduledFromId: true,
  cancellationReason: true,
  cancelledAt: true,
  noShowMarkedAt: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  patientProfile: {
    select: {
      mrn: true,
      user: { select: { id: true, name: true, phoneE164: true } },
    },
  },
  doctorProfile: {
    select: {
      registrationNumber: true,
      specialisation: true,
      user: { select: { id: true, name: true } },
    },
  },
  department: {
    select: { id: true, name: true, code: true },
  },
} as const;

/**
 * Handle database constraint violation errors (e.g. PostgreSQL exclusion constraint 23P01 or unique constraint P2002)
 * and map them to a friendly SlotTakenError / ConflictError.
 */
function handleConstraintViolation(err: unknown): never {
  const isPrismaConflict =
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: string }).code === 'P2002';

  const isPostgresExclusion =
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: string }).code === '23P01';

  if (isPrismaConflict || isPostgresExclusion) {
    throw new SlotTakenError();
  }
  throw err;
}

/**
 * Helper to check cancellation window cutoff (default 4 hours).
 */
function assertCancellationWindow(startsAt: Date, actorRole: string): void {
  if (actorRole === 'RECEPTIONIST' || actorRole === 'ADMIN') {
    return; // Staff may bypass cutoff window
  }
  const cutoffMs = config.CANCELLATION_CUTOFF_HOURS * 60 * 60 * 1000;
  const nowMs = Date.now();
  if (startsAt.getTime() - nowMs < cutoffMs) {
    throw new UnprocessableError(
      'CANCELLATION_WINDOW_PASSED',
      `Appointments cannot be cancelled or rescheduled less than ${config.CANCELLATION_CUTOFF_HOURS} hours before the appointment time.`,
    );
  }
}

// ---------------------------------------------------------------------------
// Service implementations
// ---------------------------------------------------------------------------

/**
 * Create a new appointment.
 */
export async function createAppointment(body: CreateBody, actor: Actor, ipAddress?: string) {
  assert(actor, 'appointment:book');

  // Verify patient profile
  const patient = await db.patientProfile.findUnique({
    where: { id: body.patientProfileId },
    select: { id: true, userId: true },
  });
  if (!patient) throw new NotFoundError('Patient profile');

  // If actor is PATIENT, they may only book for themselves
  if (actor.role === 'PATIENT' && actor.patientProfileId !== body.patientProfileId) {
    throw new ForbiddenError('Patients can only book appointments for themselves');
  }

  // Verify doctor profile
  const doctor = await db.doctorProfile.findUnique({
    where: { id: body.doctorProfileId },
    select: { id: true, isAcceptingPatients: true },
  });
  if (!doctor) throw new NotFoundError('Doctor profile');
  if (!doctor.isAcceptingPatients) {
    throw new UnprocessableError('DOCTOR_ON_LEAVE', 'Doctor is currently not accepting appointments');
  }

  // Verify department
  const department = await db.department.findUnique({
    where: { id: body.departmentId },
    select: { id: true, isActive: true },
  });
  if (!department) throw new NotFoundError('Department');
  if (!department.isActive) {
    throw new UnprocessableError('SLOT_UNAVAILABLE', 'Department is inactive');
  }

  const startsAt = new Date(body.startsAt);
  const endsAt = new Date(body.endsAt);

  if (endsAt <= startsAt) {
    throw new UnprocessableError('VALIDATION_FAILED', 'endsAt must be after startsAt');
  }

  // Determine booking source
  let source: BookingSource = 'SELF';
  if (actor.role === 'PATIENT') {
    source = 'SELF';
  } else if (body.source) {
    source = body.source as BookingSource;
  } else {
    source = 'FRONT_DESK';
  }

  try {
    return await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const appt = await tx.appointment.create({
        data: {
          patientProfileId: body.patientProfileId,
          doctorProfileId: body.doctorProfileId,
          departmentId: body.departmentId,
          locationId: body.locationId ?? null,
          startsAt,
          endsAt,
          status: 'SCHEDULED',
          source,
          bookedByUserId: actor.userId,
          notes: body.notes ?? null,
        },
        select: appointmentSelect,
      });

      await writeAudit(tx, { actor, ipAddress }, {
        action: 'appointment.created',
        entityType: 'Appointment',
        entityId: appt.id,
        after: {
          patientProfileId: appt.patientProfileId,
          doctorProfileId: appt.doctorProfileId,
          startsAt: appt.startsAt.toISOString(),
          status: appt.status,
        },
      });

      const reminderDate = new Date(startsAt.getTime() - 24 * 60 * 60 * 1000);
      if (reminderDate > new Date()) {
        await scheduleNotification(
          {
            userId: actor.userId,
            channel: 'IN_APP',
            template: 'APPOINTMENT_REMINDER_24H',
            payload: { appointmentId: appt.id, startsAt: appt.startsAt.toISOString() },
            scheduledFor: reminderDate,
            idempotencyKey: `appt_reminder_24h_${appt.id}`,
          },
          tx,
        );
      }

      return appt;
    });
  } catch (err) {
    handleConstraintViolation(err);
  }
}

/**
 * Cancel an appointment.
 */
export async function cancelAppointment(
  id: string,
  body: CancelBody,
  actor: Actor,
  ipAddress?: string,
) {
  const existing = await db.appointment.findUnique({
    where: { id },
    select: {
      id: true,
      patientProfileId: true,
      doctorProfileId: true,
      startsAt: true,
      status: true,
    },
  });
  if (!existing) throw new NotFoundError('Appointment');

  const targetStatus: AppointmentStatus =
    actor.role === 'PATIENT' ? 'CANCELLED_BY_PATIENT' : 'CANCELLED_BY_CLINIC';

  // Policy check: self or any
  if (actor.role === 'PATIENT') {
    assert(actor, 'appointment:cancel:self');
    if (actor.patientProfileId !== existing.patientProfileId) {
      throw new ForbiddenError('You can only cancel your own appointments');
    }
  } else {
    assert(actor, 'appointment:cancel:any');
  }

  // State machine transition validation
  assertTransition(actor.role, existing.status, targetStatus);

  // Cutoff window enforcement
  assertCancellationWindow(existing.startsAt, actor.role);

  return db.$transaction(async (tx: Prisma.TransactionClient) => {
    const updated = await tx.appointment.update({
      where: { id },
      data: {
        status: targetStatus,
        cancelledAt: new Date(),
        cancellationReason: body.reason,
      },
      select: appointmentSelect,
    });

    await writeAudit(tx, { actor, ipAddress }, {
      action: 'appointment.cancelled',
      entityType: 'Appointment',
      entityId: id,
      before: { status: existing.status },
      after: { status: targetStatus, reason: body.reason },
    });

    await cancelNotificationByIdempotencyKey(`appt_reminder_24h_${id}`, tx);
    await processWaitlistOnCancellation(
      {
        doctorProfileId: updated.doctorProfileId,
        departmentId: updated.departmentId,
        startsAt: updated.startsAt,
        endsAt: updated.endsAt,
      },
      tx,
    );

    return updated;
  });
}

/**
 * Reschedule an appointment.
 * Cancels old appointment and creates new appointment linked via rescheduledFromId inside a single transaction.
 */
export async function rescheduleAppointment(
  id: string,
  body: RescheduleBody,
  actor: Actor,
  ipAddress?: string,
) {
  const existing = await db.appointment.findUnique({
    where: { id },
    select: {
      id: true,
      patientProfileId: true,
      doctorProfileId: true,
      departmentId: true,
      locationId: true,
      startsAt: true,
      status: true,
    },
  });
  if (!existing) throw new NotFoundError('Appointment');

  if (existing.status !== 'SCHEDULED') {
    throw new UnprocessableError('INVALID_STATE_TRANSITION', 'Only SCHEDULED appointments can be rescheduled');
  }

  // Policy check
  if (actor.role === 'PATIENT') {
    assert(actor, 'appointment:reschedule:self');
    if (actor.patientProfileId !== existing.patientProfileId) {
      throw new ForbiddenError('You can only reschedule your own appointments');
    }
  } else {
    assert(actor, 'appointment:reschedule:any');
  }

  // Cutoff window check
  assertCancellationWindow(existing.startsAt, actor.role);

  const newStartsAt = new Date(body.startsAt);
  const newEndsAt = new Date(body.endsAt);

  if (newEndsAt <= newStartsAt) {
    throw new UnprocessableError('VALIDATION_FAILED', 'endsAt must be after startsAt');
  }

  try {
    return await db.$transaction(async (tx: Prisma.TransactionClient) => {
      // 1. Cancel old appointment as RESCHEDULED
      await tx.appointment.update({
        where: { id },
        data: {
          status: 'RESCHEDULED',
          cancelledAt: new Date(),
          cancellationReason: body.reason ?? 'Rescheduled to new time slot',
        },
      });

      // 2. Create new appointment linked to old
      const newAppt = await tx.appointment.create({
        data: {
          patientProfileId: existing.patientProfileId,
          doctorProfileId: existing.doctorProfileId,
          departmentId: existing.departmentId,
          locationId: existing.locationId,
          startsAt: newStartsAt,
          endsAt: newEndsAt,
          status: 'SCHEDULED',
          source: actor.role === 'PATIENT' ? 'SELF' : 'FRONT_DESK',
          bookedByUserId: actor.userId,
          rescheduledFromId: existing.id,
          notes: body.notes ?? null,
        },
        select: appointmentSelect,
      });

      await writeAudit(tx, { actor, ipAddress }, {
        action: 'appointment.rescheduled',
        entityType: 'Appointment',
        entityId: newAppt.id,
        before: { appointmentId: existing.id, startsAt: existing.startsAt.toISOString() },
        after: { appointmentId: newAppt.id, startsAt: newAppt.startsAt.toISOString() },
      });

      return newAppt;
    });
  } catch (err) {
    handleConstraintViolation(err);
  }
}

/**
 * Mark appointment as NO_SHOW (Staff only).
 */
export async function markNoShow(id: string, actor: Actor, ipAddress?: string) {
  assert(actor, 'appointment:mark-no-show');

  const existing = await db.appointment.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!existing) throw new NotFoundError('Appointment');

  assertTransition(actor.role, existing.status, 'NO_SHOW');

  return db.$transaction(async (tx: Prisma.TransactionClient) => {
    const updated = await tx.appointment.update({
      where: { id },
      data: {
        status: 'NO_SHOW',
        noShowMarkedAt: new Date(),
      },
      select: appointmentSelect,
    });

    await writeAudit(tx, { actor, ipAddress }, {
      action: 'appointment.no_show_marked',
      entityType: 'Appointment',
      entityId: id,
      before: { status: existing.status },
      after: { status: 'NO_SHOW' },
    });

    return updated;
  });
}

/**
 * Fetch a single appointment.
 */
export async function getAppointment(id: string, actor: Actor) {
  const appt = await db.appointment.findUnique({
    where: { id },
    select: appointmentSelect,
  });
  if (!appt) throw new NotFoundError('Appointment');

  assert(actor, 'appointment:read', {
    ownerId: appt.patientProfileId,
    doctorProfileId: appt.doctorProfileId,
  });

  return appt;
}

/**
 * List appointments with role-scoped filters & pagination.
 */
export async function listAppointments(query: Query, actor: Actor) {
  const { page, limit, patientProfileId, doctorProfileId, departmentId, status, from, to } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.AppointmentWhereInput = {
    ...(status ? { status } : {}),
    ...(departmentId ? { departmentId } : {}),
    ...(from || to
      ? {
          startsAt: {
            ...(from ? { gte: new Date(from) } : {}),
            ...(to ? { lte: new Date(to) } : {}),
          },
        }
      : {}),
  };

  // Role scoping rules:
  if (actor.role === 'PATIENT') {
    where.patientProfileId = actor.patientProfileId ?? 'unmapped';
  } else if (patientProfileId) {
    where.patientProfileId = patientProfileId;
  }

  if (actor.role === 'DOCTOR') {
    where.doctorProfileId = actor.doctorProfileId ?? 'unmapped';
  } else if (doctorProfileId) {
    where.doctorProfileId = doctorProfileId;
  }

  const [items, total] = await Promise.all([
    db.appointment.findMany({
      where,
      skip,
      take: limit,
      orderBy: { startsAt: 'asc' },
      select: appointmentSelect,
    }),
    db.appointment.count({ where }),
  ]);

  return { items, total, page, limit };
}
