/**
 * Slot computation service.
 *
 * Algorithm:
 *   1. Load AvailabilityRule rows for the doctor that are active in [from, to].
 *   2. Iterate each calendar day in the range (in clinic timezone).
 *   3. For each day, find matching rules by dayOfWeek + effectiveFrom/To.
 *   4. Expand each matching rule into individual slot windows.
 *   5. Add EXTRA_SESSION exceptions as additional slots.
 *   6. Remove slots falling within LEAVE exception windows.
 *   7. Mark slots that overlap an existing blocking appointment as booked.
 *
 * All time arithmetic is done in UTC. Wall-clock times (HH:MM) stored in
 * availability rules are interpreted in the clinic timezone.
 *
 * The function does NOT consult the DB about the doctor's existence —
 * callers must ensure the doctor exists before calling.
 */

import { db } from '../../core/db.js';
import type { AvailabilityRule } from '@prisma/client';
import { BLOCKING_APPOINTMENT_STATUSES } from '@clintry/shared';
import { wallClockToUtc, getLocalDate } from './tz-utils.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface Slot {
  startsAt: Date;
  endsAt: Date;
  available: boolean; // false = booked
}

// wallClockToUtc and getLocalDate are imported from './tz-utils.js'



// ---------------------------------------------------------------------------
// Core computation
// ---------------------------------------------------------------------------

/**
 * Derive all bookable slots for a doctor in [from, to].
 *
 * @param doctorProfileId  - The doctor's profile id
 * @param from             - UTC start of the range (inclusive)
 * @param to               - UTC end of the range (inclusive)
 * @param timezone         - Clinic timezone string (e.g. 'Asia/Kolkata')
 */
export async function computeSlots(
  doctorProfileId: string,
  from: Date,
  to: Date,
  timezone: string,
): Promise<Slot[]> {
  // Load all rules that could be relevant (effectiveFrom <= to AND (effectiveTo IS NULL OR effectiveTo >= from))
  const rules = await db.availabilityRule.findMany({
    where: {
      doctorProfileId,
      effectiveFrom: { lte: to },
      OR: [
        { effectiveTo: null },
        { effectiveTo: { gte: from } },
      ],
    },
  });

  // Load exceptions overlapping [from, to]
  const exceptions = await db.availabilityException.findMany({
    where: {
      doctorProfileId,
      startsAt: { lte: to },
      endsAt: { gte: from },
    },
  });

  // Load blocking appointments overlapping [from, to]
  const appointments = await db.appointment.findMany({
    where: {
      doctorProfileId,
      status: { in: [...BLOCKING_APPOINTMENT_STATUSES] },
      startsAt: { lte: to },
      endsAt: { gte: from },
    },
    select: { startsAt: true, endsAt: true },
  });

  // Expand rules into raw slots per calendar day
  const rawSlots: Slot[] = [];

  // Iterate calendar days in the range
  const dayMs = 24 * 60 * 60 * 1000;
  let cursor = new Date(from);

  while (cursor <= to) {
    const { dateStr, dayOfWeek } = getLocalDate(cursor, timezone);

    // Find rules matching this day
    const dayRules = rules.filter((r) => {
      if (r.dayOfWeek !== dayOfWeek) return false;
      // effectiveFrom (stored as @db.Date — compare date strings)
      const effFrom = r.effectiveFrom.toISOString().slice(0, 10);
      if (dateStr < effFrom) return false;
      if (r.effectiveTo) {
        const effTo = r.effectiveTo.toISOString().slice(0, 10);
        if (dateStr > effTo) return false;
      }
      return true;
    });

    for (const rule of dayRules) {
      expandRule(rule, dateStr, timezone, rawSlots);
    }

    cursor = new Date(cursor.getTime() + dayMs);
  }

  // Add EXTRA_SESSION exceptions as slots
  for (const exc of exceptions) {
    if (exc.type === 'EXTRA_SESSION') {
      rawSlots.push({ startsAt: exc.startsAt, endsAt: exc.endsAt, available: true });
    }
  }

  // Remove slots that fall within LEAVE exceptions
  const leaveExceptions = exceptions.filter((e) => e.type === 'LEAVE');
  const slotsAfterLeave = rawSlots.filter((slot) =>
    !leaveExceptions.some(
      (leave) => slot.startsAt >= leave.startsAt && slot.startsAt < leave.endsAt,
    ),
  );

  // Mark booked slots
  const result: Slot[] = slotsAfterLeave.map((slot) => {
    const isBooked = appointments.some(
      (appt) =>
        // Overlap: appt starts before slot ends AND appt ends after slot starts
        appt.startsAt < slot.endsAt && appt.endsAt > slot.startsAt,
    );
    return { ...slot, available: !isBooked };
  });

  // Sort chronologically and deduplicate (two rules might produce same startsAt)
  return deduplicateAndSort(result);
}

/**
 * Expand a single AvailabilityRule on a given date into Slot objects.
 * Writes directly into the provided slots array.
 */
function expandRule(
  rule: AvailabilityRule,
  dateStr: string,
  timezone: string,
  slots: Slot[],
): void {
  const slotMs = rule.slotMinutes * 60 * 1000;
  let slotStart = wallClockToUtc(dateStr, rule.startTime, timezone);
  const periodEnd = wallClockToUtc(dateStr, rule.endTime, timezone);

  while (slotStart.getTime() + slotMs <= periodEnd.getTime()) {
    const slotEnd = new Date(slotStart.getTime() + slotMs);
    slots.push({ startsAt: slotStart, endsAt: slotEnd, available: true });
    slotStart = slotEnd;
  }
}

/**
 * Sort slots chronologically, deduplicating by startsAt (keep first).
 */
function deduplicateAndSort(slots: Slot[]): Slot[] {
  const seen = new Set<number>();
  return slots
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .filter((s) => {
      const key = s.startsAt.getTime();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
