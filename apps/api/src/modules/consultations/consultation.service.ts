import { db } from '../../core/db.js';
import { writeAudit, type AuditContext } from '../../core/audit.js';
import { NotFoundError, ConflictError, ForbiddenError, UnprocessableError } from '../../core/errors.js';
import { assert, type Actor } from '../../core/policy.js';
import * as bookingService from '../appointments/booking.service.js';
import type { z } from 'zod';
import type {
  RecordConsultationSchema,
  AmendConsultationSchema,
  ScheduleFollowUpSchema,
} from '@clintry/shared';

type RecordBody = z.infer<typeof RecordConsultationSchema>;
type AmendBody = z.infer<typeof AmendConsultationSchema>;
type FollowUpBody = z.infer<typeof ScheduleFollowUpSchema>;

/**
 * Record a new consultation (append-only creation).
 */
export async function recordConsultation(data: RecordBody, actor: Actor, ip?: string) {
  const appt = await db.appointment.findUnique({
    where: { id: data.appointmentId },
  });

  if (!appt) {
    throw new NotFoundError('Appointment');
  }

  assert(actor, 'consultation:create', { doctorProfileId: appt.doctorProfileId });

  // Check if consultation already exists
  const existing = await db.consultation.findUnique({
    where: { appointmentId: data.appointmentId },
  });
  if (existing) {
    throw new ConflictError('CONFLICT', 'Consultation has already been recorded for this appointment.');
  }

  const now = new Date();
  const auditCtx: AuditContext = { actor, ipAddress: ip };

  const result = await db.$transaction(async (tx) => {
    const consultation = await tx.consultation.create({
      data: {
        appointmentId: data.appointmentId,
        complaint: data.complaint,
        findings: data.findings,
        diagnosis: data.diagnosis,
        advice: data.advice,
        signedAt: data.signNow ? now : null,
      },
      include: {
        appointment: {
          include: {
            patientProfile: {
              select: { mrn: true, user: { select: { name: true } } },
            },
          },
        },
      },
    });

    await writeAudit(tx, auditCtx, {
      action: 'consultation.recorded',
      entityType: 'Consultation',
      entityId: consultation.id,
      after: {
        appointmentId: consultation.appointmentId,
        signed: !!consultation.signedAt,
      },
    });

    return consultation;
  });

  return result;
}

/**
 * Create an amendment row for a consultation (preserves original consultation row).
 */
export async function amendConsultation(
  consultationId: string,
  data: AmendBody,
  actor: Actor,
  ip?: string,
) {
  const consultation = await db.consultation.findUnique({
    where: { id: consultationId },
    include: { appointment: true },
  });

  if (!consultation) {
    throw new NotFoundError('Consultation');
  }

  assert(actor, 'consultation:amend', { doctorProfileId: consultation.appointment.doctorProfileId });

  const auditCtx: AuditContext = { actor, ipAddress: ip };

  const amendment = await db.$transaction(async (tx) => {
    const created = await tx.consultationAmendment.create({
      data: {
        consultationId,
        amendedByUserId: actor.userId,
        reason: data.reason,
        complaint: data.complaint,
        findings: data.findings,
        diagnosis: data.diagnosis,
        advice: data.advice,
      },
    });

    await writeAudit(tx, auditCtx, {
      action: 'consultation.amended',
      entityType: 'ConsultationAmendment',
      entityId: created.id,
      after: {
        consultationId,
        reason: data.reason,
      },
    });

    return created;
  });

  return amendment;
}

/**
 * Digitally sign a consultation record.
 */
export async function signConsultation(consultationId: string, actor: Actor, ip?: string) {
  const consultation = await db.consultation.findUnique({
    where: { id: consultationId },
    include: { appointment: true },
  });

  if (!consultation) {
    throw new NotFoundError('Consultation');
  }

  assert(actor, 'consultation:sign', { doctorProfileId: consultation.appointment.doctorProfileId });

  if (consultation.signedAt) {
    throw new ConflictError('CONFLICT', 'Consultation is already digitally signed.');
  }

  const now = new Date();
  const auditCtx: AuditContext = { actor, ipAddress: ip };

  const updated = await db.$transaction(async (tx) => {
    const result = await tx.consultation.update({
      where: { id: consultationId },
      data: { signedAt: now },
    });

    await writeAudit(tx, auditCtx, {
      action: 'consultation.signed',
      entityType: 'Consultation',
      entityId: result.id,
      after: { signedAt: now },
    });

    return result;
  });

  return updated;
}

/**
 * Get consultation with amendments and prescriptions, applying privacy authorization checks.
 */
export async function getConsultation(idOrApptId: string, actor: Actor) {
  const consultation = await db.consultation.findFirst({
    where: {
      OR: [{ id: idOrApptId }, { appointmentId: idOrApptId }],
    },
    include: {
      appointment: {
        include: {
          patientProfile: {
            select: {
              id: true,
              mrn: true,
              dateOfBirth: true,
              gender: true,
              allergies: true,
              user: { select: { name: true, phoneE164: true } },
            },
          },
          doctorProfile: {
            select: {
              id: true,
              registrationNumber: true,
              specialisation: true,
              user: { select: { name: true } },
            },
          },
          department: { select: { name: true, code: true } },
        },
      },
      amendments: {
        orderBy: { createdAt: 'asc' },
      },
      prescriptions: {
        include: { items: { orderBy: { sortOrder: 'asc' } } },
      },
    },
  });

  if (!consultation) {
    throw new NotFoundError('Consultation');
  }

  assert(actor, 'consultation:read', { doctorProfileId: consultation.appointment.doctorProfileId });

  if (actor.role === 'PATIENT' && actor.patientProfileId !== consultation.appointment.patientProfileId) {
    throw new ForbiddenError('You may only view your own consultation records.');
  }

  return consultation;
}

/**
 * Schedule a follow-up appointment from a consultation record.
 */
export async function scheduleFollowUp(data: FollowUpBody, actor: Actor, ip?: string) {
  const consultation = await db.consultation.findUnique({
    where: { id: data.consultationId },
    include: { appointment: true },
  });

  if (!consultation) {
    throw new NotFoundError('Consultation');
  }

  const durationMs = (data.durationMinutes ?? 15) * 60 * 1000;
  const startsAtDate = new Date(data.startsAt);
  const endsAtDate = new Date(startsAtDate.getTime() + durationMs);

  const followUpAppt = await bookingService.createAppointment(
    {
      patientProfileId: consultation.appointment.patientProfileId,
      doctorProfileId: consultation.appointment.doctorProfileId,
      departmentId: consultation.appointment.departmentId,
      locationId: consultation.appointment.locationId ?? undefined,
      startsAt: startsAtDate.toISOString(),
      endsAt: endsAtDate.toISOString(),
      source: actor.role === 'PATIENT' ? 'SELF' : 'FRONT_DESK',
      notes: data.notes ? `Follow-up: ${data.notes}` : `Follow-up to consultation ${consultation.id}`,
    },
    actor,
    ip,
  );

  return followUpAppt;
}
