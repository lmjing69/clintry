import { db } from '../../core/db.js';

export interface WaitTimeEstimate {
  expectedConsultationMinutes: number;
  estimatedWaitMinutes: number;
  sampleSize: number;
  isFallback: boolean;
}

/**
 * Calculates rolling median duration for a doctor's consultations (last 30 completed).
 * Falls back to doctor's defaultConsultationMinutes if fewer than 5 samples exist.
 */
export async function calculateDoctorWaitTime(
  doctorProfileId: string,
  positionsAhead: number,
): Promise<WaitTimeEstimate> {
  // Query last 30 completed queue entries for this doctor
  const completedEntries = await db.queueEntry.findMany({
    where: {
      appointment: { doctorProfileId },
      startedAt: { not: null },
      endedAt: { not: null },
    },
    orderBy: { endedAt: 'desc' },
    take: 30,
    select: { startedAt: true, endedAt: true },
  });

  const durations: number[] = [];
  for (const entry of completedEntries) {
    if (entry.startedAt && entry.endedAt) {
      const minutes = (entry.endedAt.getTime() - entry.startedAt.getTime()) / (1000 * 60);
      if (minutes > 0 && minutes < 300) { // filter outliers > 5 hours
        durations.push(minutes);
      }
    }
  }

  let expectedMinutes: number;
  let isFallback = false;

  if (durations.length < 5) {
    isFallback = true;
    const doctor = await db.doctorProfile.findUnique({
      where: { id: doctorProfileId },
      select: { defaultConsultationMinutes: true },
    });
    expectedMinutes = doctor?.defaultConsultationMinutes ?? 15;
  } else {
    // Calculate median
    durations.sort((a, b) => a - b);
    const mid = Math.floor(durations.length / 2);
    const d1 = durations[mid - 1] ?? 15;
    const d2 = durations[mid] ?? 15;
    if (durations.length % 2 === 0) {
      expectedMinutes = Math.round((d1 + d2) / 2);
    } else {
      expectedMinutes = Math.round(d2);
    }
  }

  expectedMinutes = Math.max(1, expectedMinutes);
  const estimatedWaitMinutes = Math.max(0, positionsAhead * expectedMinutes);

  return {
    expectedConsultationMinutes: expectedMinutes,
    estimatedWaitMinutes,
    sampleSize: durations.length,
    isFallback,
  };
}
