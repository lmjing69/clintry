import { db } from '../../core/db.js';
import { writeAudit, type AuditContext } from '../../core/audit.js';
import { NotFoundError, ForbiddenError, ConflictError } from '../../core/errors.js';
import { assert, can, type Actor } from '../../core/policy.js';
import { assertTransition } from '../appointments/state-machine.js';
import { calculateDoctorWaitTime } from './wait-time.service.js';
import { broadcastQueueUpdate } from './queue.sse.js';

export interface QueueEntryWithDetails {
  id: string;
  appointmentId: string;
  position: number;
  checkedInAt: Date;
  calledAt: Date | null;
  startedAt: Date | null;
  endedAt: Date | null;
  appointment: {
    id: string;
    patientProfileId: string;
    doctorProfileId: string;
    departmentId: string;
    startsAt: Date;
    endsAt: Date;
    status: string;
    patientProfile: {
      mrn: string;
      user: { name: string; phoneE164: string | null };
    };
  };
  estimatedWaitMinutes?: number;
}

/**
 * Check-in an appointment:
 * 1. Checks policy & ownership.
 * 2. Checks state transition SCHEDULED -> CHECKED_IN.
 * 3. Assigns queue position = max(positions today) + 1.
 * 4. Creates QueueEntry & updates appointment status inside a transaction.
 * 5. Writes audit log & broadcasts SSE event.
 */
export async function checkInAppointment(
  appointmentId: string,
  actor: Actor,
  ip?: string,
) {
  assert(actor, 'appointment:check-in');

  const appt = await db.appointment.findUnique({
    where: { id: appointmentId },
    include: {
      patientProfile: {
        select: { userId: true },
      },
    },
  });

  if (!appt) {
    throw new NotFoundError('Appointment');
  }

  // Ownership check for patients
  if (actor.role === 'PATIENT' && actor.patientProfileId !== appt.patientProfileId) {
    throw new ForbiddenError('You can only check in for your own appointment.');
  }

  assertTransition(actor.role, appt.status as any, 'CHECKED_IN');

  // Check if queue entry already exists
  const existingQueue = await db.queueEntry.findUnique({
    where: { appointmentId },
  });
  if (existingQueue) {
    throw new ConflictError('CONFLICT', 'Appointment is already checked in');
  }

  const auditCtx: AuditContext = { actor, ipAddress: ip };

  // Calculate day bounds in UTC for the appointment start date
  const dayStart = new Date(appt.startsAt);
  dayStart.setUTCHours(0, 0, 0, 0);
  const dayEnd = new Date(appt.startsAt);
  dayEnd.setUTCHours(23, 59, 59, 999);

  const result = await db.$transaction(async (tx) => {
    const updatedAppt = await tx.appointment.update({
      where: { id: appointmentId },
      data: { status: 'CHECKED_IN' },
    });

    const activeCount = await tx.queueEntry.count({
      where: {
        appointment: {
          doctorProfileId: appt.doctorProfileId,
          startsAt: { gte: dayStart, lte: dayEnd },
        },
        endedAt: null,
      },
    });

    const queueEntry = await tx.queueEntry.create({
      data: {
        appointmentId,
        position: activeCount + 1,
        checkedInAt: new Date(),
      },
      include: {
        appointment: {
          include: {
            patientProfile: {
              select: { mrn: true, user: { select: { name: true, phoneE164: true } } },
            },
          },
        },
      },
    });

    await writeAudit(tx, auditCtx, {
      action: 'queue.check_in',
      entityType: 'Appointment',
      entityId: appointmentId,
      before: { status: appt.status },
      after: { status: 'CHECKED_IN', queueEntryId: queueEntry.id, position: queueEntry.position },
    });

    return queueEntry;
  });

  broadcastQueueUpdate(appt.doctorProfileId, 'check_in', {
    appointmentId,
    queueEntryId: result.id,
    position: result.position,
  });

  return result;
}

/**
 * Call next patient in doctor's queue (CHECKED_IN -> IN_PROGRESS).
 * Uses SELECT ... FOR UPDATE SKIP LOCKED inside the transaction to ensure
 * only one concurrent call-next succeeds — eliminates the TOCTOU race.
 */
export async function callNextPatient(
  doctorProfileId: string,
  actor: Actor,
  ip?: string,
) {
  assert(actor, 'queue:call-next');
  if (actor.role === 'DOCTOR' && actor.doctorProfileId !== doctorProfileId) {
    throw new ForbiddenError('Doctors can only call patients from their own queue.');
  }

  const now = new Date();
  const auditCtx: AuditContext = { actor, ipAddress: ip };

  const updatedEntry = await db.$transaction(async (tx) => {
    // Atomically lock the next waiting queue entry — SKIP LOCKED means a second
    // concurrent request will find no rows and throw immediately.
    const locked = await tx.$queryRaw<{ id: string; appointment_id: string }[]>`
      SELECT qe.id, qe.appointment_id
      FROM "queue_entries" qe
      JOIN "appointments" a ON a.id = qe.appointment_id
      WHERE a.doctor_profile_id = ${doctorProfileId}
        AND a.status = 'CHECKED_IN'
        AND qe.started_at IS NULL
      ORDER BY qe.position ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    `;

    if (locked.length === 0) {
      throw new NotFoundError('QueueEntry');
    }

    const { id: queueEntryId, appointment_id: appointmentId } = locked[0]!;

    // Fetch the full queue entry and appointment for state machine validation
    const nextWaiting = await tx.queueEntry.findUnique({
      where: { id: queueEntryId },
      include: { appointment: true },
    });

    if (!nextWaiting) throw new NotFoundError('QueueEntry');

    assertTransition(actor.role, nextWaiting.appointment.status as any, 'IN_PROGRESS');

    await tx.appointment.update({
      where: { id: appointmentId },
      data: { status: 'IN_PROGRESS' },
    });

    const entry = await tx.queueEntry.update({
      where: { id: queueEntryId },
      data: {
        calledAt: now,
        startedAt: now,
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
      action: 'queue.call_next',
      entityType: 'QueueEntry',
      entityId: entry.id,
      before: { status: nextWaiting.appointment.status },
      after: { status: 'IN_PROGRESS', calledAt: now, startedAt: now },
    });

    return entry;
  });

  broadcastQueueUpdate(doctorProfileId, 'call_next', {
    appointmentId: updatedEntry.appointment.id,
    queueEntryId: updatedEntry.id,
  });

  return updatedEntry;
}


/**
 * Complete active consultation queue entry (IN_PROGRESS -> COMPLETED).
 */
export async function completeQueueEntry(
  appointmentId: string,
  actor: Actor,
  ip?: string,
) {
  const appt = await db.appointment.findUnique({
    where: { id: appointmentId },
    include: { queueEntry: true },
  });

  if (!appt || !appt.queueEntry) {
    throw new NotFoundError('QueueEntry');
  }

  assert(actor, 'consultation:create', { doctorProfileId: appt.doctorProfileId });
  assertTransition(actor.role, appt.status as any, 'COMPLETED');

  const now = new Date();
  const auditCtx: AuditContext = { actor, ipAddress: ip };

  const result = await db.$transaction(async (tx) => {
    await tx.appointment.update({
      where: { id: appointmentId },
      data: { status: 'COMPLETED' },
    });

    const updatedEntry = await tx.queueEntry.update({
      where: { id: appt.queueEntry!.id },
      data: { endedAt: now },
      include: {
        appointment: {
          include: {
            patientProfile: {
              select: { mrn: true, user: { select: { name: true, phoneE164: true } } },
            },
          },
        },
      },
    });

    await writeAudit(tx, auditCtx, {
      action: 'queue.completed',
      entityType: 'QueueEntry',
      entityId: updatedEntry.id,
      before: { status: appt.status },
      after: { status: 'COMPLETED', endedAt: now },
    });

    return updatedEntry;
  });

  broadcastQueueUpdate(appt.doctorProfileId, 'completed', {
    appointmentId,
    queueEntryId: result.id,
  });

  return result;
}

/**
 * Get current queue for a doctor on a specific date with wait-time estimates.
 */
export async function getDoctorQueue(
  doctorProfileId: string,
  dateStr?: string,
  actor?: Actor,
) {
  if (actor) {
    assert(actor, 'queue:read');
  }

  const targetDate = dateStr ? new Date(dateStr) : new Date();
  const dayStart = new Date(targetDate);
  dayStart.setUTCHours(0, 0, 0, 0);
  const dayEnd = new Date(targetDate);
  dayEnd.setUTCHours(23, 59, 59, 999);

  const entries = await db.queueEntry.findMany({
    where: {
      appointment: {
        doctorProfileId,
        startsAt: { gte: dayStart, lte: dayEnd },
      },
    },
    orderBy: { position: 'asc' },
    include: {
      appointment: {
        select: {
          id: true,
          patientProfileId: true,
          doctorProfileId: true,
          departmentId: true,
          startsAt: true,
          endsAt: true,
          status: true,
          patientProfile: {
            select: {
              mrn: true,
              // phoneE164 deliberately excluded — SSE is accessible to front-desk
              // staff and broadcasting phone numbers over SSE is unnecessary PHI exposure.
              user: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  // Calculate wait times for checked-in entries.
  // Pre-fetch the rolling median ONCE (not once per patient entry) to avoid N+1.
  const waitingEntries = entries.filter((e) => e.appointment.status === 'CHECKED_IN' && !e.startedAt);

  // Pre-fetch the single doctor median so all per-patient calculations reuse it.
  const sharedEstimate = waitingEntries.length > 0
    ? await calculateDoctorWaitTime(doctorProfileId, 0)
    : null;

  const decoratedEntries = entries.map((entry) => {
    if (entry.appointment.status === 'CHECKED_IN' && !entry.startedAt && sharedEstimate) {
      const positionsAhead = waitingEntries.filter((e) => e.position < entry.position).length;
      const estimatedWaitMinutes = Math.max(0, positionsAhead * sharedEstimate.expectedConsultationMinutes);
      return {
        ...entry,
        estimatedWaitMinutes,
        expectedConsultationMinutes: sharedEstimate.expectedConsultationMinutes,
      };
    }
    return entry;
  });

  return decoratedEntries;
}


/**
 * Get patient's position and estimated wait time in their active doctor queue.
 */
export async function getPatientQueuePosition(patientProfileId: string, actor: Actor) {
  if (actor.role === 'PATIENT' && actor.patientProfileId !== patientProfileId) {
    throw new ForbiddenError('You can only view your own queue position.');
  }

  // Find active checked-in or in-progress appointment
  const activeAppt = await db.appointment.findFirst({
    where: {
      patientProfileId,
      status: { in: ['CHECKED_IN', 'IN_PROGRESS'] },
    },
    include: {
      queueEntry: true,
      doctorProfile: { select: { user: { select: { name: true } } } },
    },
    orderBy: { startsAt: 'desc' },
  });

  if (!activeAppt || !activeAppt.queueEntry) {
    return null;
  }

  if (activeAppt.status === 'IN_PROGRESS') {
    return {
      appointmentId: activeAppt.id,
      status: 'IN_PROGRESS',
      doctorName: activeAppt.doctorProfile.user.name,
      position: activeAppt.queueEntry.position,
      positionsAhead: 0,
      estimatedWaitMinutes: 0,
    };
  }

  const positionsAhead = await db.queueEntry.count({
    where: {
      appointment: {
        doctorProfileId: activeAppt.doctorProfileId,
        status: 'CHECKED_IN',
      },
      position: { lt: activeAppt.queueEntry.position },
      startedAt: null,
    },
  });

  const estimate = await calculateDoctorWaitTime(activeAppt.doctorProfileId, positionsAhead);

  return {
    appointmentId: activeAppt.id,
    status: activeAppt.status,
    doctorName: activeAppt.doctorProfile.user.name,
    position: activeAppt.queueEntry.position,
    positionsAhead,
    estimatedWaitMinutes: estimate.estimatedWaitMinutes,
    expectedConsultationMinutes: estimate.expectedConsultationMinutes,
  };
}
