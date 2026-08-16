/**
 * Leave conflict service.
 *
 * When a LEAVE exception is created for a doctor, this service queries for
 * existing SCHEDULED appointments that fall within the exception window.
 *
 * The service returns the conflicting appointments — it never cancels them.
 * Staff must resolve each conflict individually via the appointments module.
 * This matches the plan requirement: "flag, notify, require staff resolution — never silently drop".
 */

import { db } from '../../core/db.js';

export interface ConflictingAppointment {
  id: string;
  startsAt: Date;
  endsAt: Date;
  patientName: string;
  patientProfileId: string;
}

/**
 * Find SCHEDULED appointments for this doctor that overlap [startsAt, endsAt).
 *
 * Only SCHEDULED status is returned — CHECKED_IN and IN_PROGRESS appointments
 * during a leave would be an operational error and should be resolved before
 * the leave is entered.
 */
export async function findLeaveConflicts(
  doctorProfileId: string,
  leaveStartsAt: Date,
  leaveEndsAt: Date,
): Promise<ConflictingAppointment[]> {
  const conflicts = await db.appointment.findMany({
    where: {
      doctorProfileId,
      status: 'SCHEDULED',
      // Overlap: appt starts before leave ends AND appt ends after leave starts
      startsAt: { lt: leaveEndsAt },
      endsAt: { gt: leaveStartsAt },
    },
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      patientProfileId: true,
      patientProfile: {
        select: {
          user: { select: { name: true } },
        },
      },
    },
    orderBy: { startsAt: 'asc' },
  });

  return conflicts.map((c) => ({
    id: c.id,
    startsAt: c.startsAt,
    endsAt: c.endsAt,
    patientProfileId: c.patientProfileId,
    patientName: c.patientProfile.user.name,
  }));
}
