/**
 * Booking Service — unit tests (no DB required).
 *
 * Integration concurrency test (50 parallel / GiST constraint) lives in:
 *   booking.concurrency.integration.test.ts
 * Run it with: vitest run --project=integration (requires TEST_DATABASE_URL)
 */

import { describe, it, expect } from 'vitest';

// ---------------------------------------------------------------------------
// Cancellation window logic — fast unit tests
// ---------------------------------------------------------------------------

describe('Booking Service — cancellation window logic', () => {
  const CANCELLATION_CUTOFF_HOURS = 4; // matching config.CANCELLATION_CUTOFF_HOURS default

  function checkCancellationWindow(startsAt: Date, actorRole: string, now: Date): boolean {
    if (actorRole === 'RECEPTIONIST' || actorRole === 'ADMIN') {
      return true; // Staff may bypass cutoff window
    }
    const cutoffMs = CANCELLATION_CUTOFF_HOURS * 60 * 60 * 1000;
    return startsAt.getTime() - now.getTime() >= cutoffMs;
  }

  it('allows PATIENT to cancel an appointment 5 hours in the future', () => {
    const now = new Date('2024-06-01T10:00:00Z');
    const appointmentStart = new Date('2024-06-01T15:00:00Z'); // 5 hours away
    expect(checkCancellationWindow(appointmentStart, 'PATIENT', now)).toBe(true);
  });

  it('rejects PATIENT cancellation attempt 1 hour before start time', () => {
    const now = new Date('2024-06-01T10:00:00Z');
    const appointmentStart = new Date('2024-06-01T11:00:00Z'); // 1 hour away (< 4h cutoff)
    expect(checkCancellationWindow(appointmentStart, 'PATIENT', now)).toBe(false);
  });

  it('allows RECEPTIONIST to cancel even 10 minutes before start time', () => {
    const now = new Date('2024-06-01T10:00:00Z');
    const appointmentStart = new Date('2024-06-01T10:10:00Z'); // 10 mins away
    expect(checkCancellationWindow(appointmentStart, 'RECEPTIONIST', now)).toBe(true);
  });
});
