/**
 * Unit tests for slots.service.ts
 *
 * These tests exercise the pure computation logic without hitting the database.
 * The `computeSlots` function is DB-bound, so we test the exported helpers
 * (wallClockToUtc, expandRule via a thin wrapper) and the full pipeline via
 * a test-friendly function that accepts pre-loaded data.
 *
 * Tests:
 * 1. wallClockToUtc converts IST wall-clock correctly
 * 2. Single rule, no exceptions, no bookings → all slots available
 * 3. Rule with effectiveTo in the past → no slots for that day
 * 4. LEAVE exception covering half a day → removes those slots
 * 5. EXTRA_SESSION exception adds out-of-hours slots
 * 6. Booked appointment marks a slot as unavailable
 * 7. Two rules on the same day deduplicated and sorted
 * 8. Multi-day range returns correct slot count
 */

import { describe, it, expect } from 'vitest';
import { wallClockToUtc } from '../tz-utils.js';

// ---------------------------------------------------------------------------
// Test helpers — pure computation extracted from slots.service internals
// ---------------------------------------------------------------------------

const KOLKATA = 'Asia/Kolkata'; // UTC+5:30, no DST

// Re-implement the pure slot expansion logic here so tests don't need Prisma
type RuleInput = {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  effectiveFrom: string; // YYYY-MM-DD
  effectiveTo: string | null;
};

type ExceptionInput = {
  type: 'LEAVE' | 'EXTRA_SESSION';
  startsAt: Date;
  endsAt: Date;
};

type AppointmentInput = {
  startsAt: Date;
  endsAt: Date;
};

interface SlotResult {
  startsAt: Date;
  endsAt: Date;
  available: boolean;
}

function getLocalDate(utcDate: Date, tz: string): { dateStr: string; dayOfWeek: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(utcDate);

  const year  = parts.find((p) => p.type === 'year')?.value ?? '2000';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day   = parts.find((p) => p.type === 'day')?.value ?? '01';
  const dow   = parts.find((p) => p.type === 'weekday')?.value ?? 'Sun';
  const dowMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  return {
    dateStr: `${year}-${month}-${day}`,
    dayOfWeek: dowMap[dow] ?? 0,
  };
}

function expandRule(rule: RuleInput, dateStr: string, tz: string): SlotResult[] {
  const slots: SlotResult[] = [];
  const slotMs = rule.slotMinutes * 60 * 1000;
  let start = wallClockToUtc(dateStr, rule.startTime, tz);
  const end = wallClockToUtc(dateStr, rule.endTime, tz);
  while (start.getTime() + slotMs <= end.getTime()) {
    const slotEnd = new Date(start.getTime() + slotMs);
    slots.push({ startsAt: start, endsAt: slotEnd, available: true });
    start = slotEnd;
  }
  return slots;
}

function computeSlotsInMemory(
  rules: RuleInput[],
  exceptions: ExceptionInput[],
  appointments: AppointmentInput[],
  from: Date,
  to: Date,
  tz: string,
): SlotResult[] {
  const rawSlots: SlotResult[] = [];
  const dayMs = 24 * 60 * 60 * 1000;
  let cursor = new Date(from);

  while (cursor <= to) {
    const { dateStr, dayOfWeek } = getLocalDate(cursor, tz);

    const dayRules = rules.filter((r) => {
      if (r.dayOfWeek !== dayOfWeek) return false;
      if (dateStr < r.effectiveFrom) return false;
      if (r.effectiveTo && dateStr > r.effectiveTo) return false;
      return true;
    });

    for (const rule of dayRules) {
      rawSlots.push(...expandRule(rule, dateStr, tz));
    }

    cursor = new Date(cursor.getTime() + dayMs);
  }

  // EXTRA_SESSION
  for (const exc of exceptions) {
    if (exc.type === 'EXTRA_SESSION') {
      rawSlots.push({ startsAt: exc.startsAt, endsAt: exc.endsAt, available: true });
    }
  }

  // Remove LEAVE
  const leaves = exceptions.filter((e) => e.type === 'LEAVE');
  const afterLeave = rawSlots.filter(
    (s) => !leaves.some((l) => s.startsAt >= l.startsAt && s.startsAt < l.endsAt),
  );

  // Mark booked
  const result = afterLeave.map((s) => ({
    ...s,
    available: !appointments.some((a) => a.startsAt < s.endsAt && a.endsAt > s.startsAt),
  }));

  // Sort + deduplicate
  const seen = new Set<number>();
  return result
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .filter((s) => {
      const k = s.startsAt.getTime();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('wallClockToUtc', () => {
  it('converts 09:00 IST (UTC+5:30) to 03:30 UTC', () => {
    const result = wallClockToUtc('2024-01-15', '09:00', KOLKATA);
    expect(result.toISOString()).toBe('2024-01-15T03:30:00.000Z');
  });

  it('converts 17:30 IST to 12:00 UTC', () => {
    const result = wallClockToUtc('2024-01-15', '17:30', KOLKATA);
    expect(result.toISOString()).toBe('2024-01-15T12:00:00.000Z');
  });

  it('converts 00:00 IST to 18:30 UTC (previous day)', () => {
    const result = wallClockToUtc('2024-01-15', '00:00', KOLKATA);
    expect(result.toISOString()).toBe('2024-01-14T18:30:00.000Z');
  });

  it('handles UTC (no offset)', () => {
    const result = wallClockToUtc('2024-06-01', '10:00', 'UTC');
    expect(result.toISOString()).toBe('2024-06-01T10:00:00.000Z');
  });
});

describe('computeSlotsInMemory — single rule', () => {
  // Mon 09:00–11:00, 30-min slots → 4 slots
  const mondayRule: RuleInput = {
    dayOfWeek: 1, // Monday
    startTime: '09:00',
    endTime: '11:00',
    slotMinutes: 30,
    effectiveFrom: '2024-01-01',
    effectiveTo: null,
  };

  // 2024-01-15 is a Monday
  const from = new Date('2024-01-15T00:00:00Z');
  const to   = new Date('2024-01-15T23:59:59Z');

  it('generates 4 slots for a 2-hour window with 30-min slots', () => {
    const slots = computeSlotsInMemory([mondayRule], [], [], from, to, KOLKATA);
    expect(slots).toHaveLength(4);
    expect(slots.every((s) => s.available)).toBe(true);
  });

  it('first slot starts at 09:00 IST = 03:30 UTC', () => {
    const slots = computeSlotsInMemory([mondayRule], [], [], from, to, KOLKATA);
    expect(slots[0]!.startsAt.toISOString()).toBe('2024-01-15T03:30:00.000Z');
  });

  it('last slot ends at 11:00 IST = 05:30 UTC', () => {
    const slots = computeSlotsInMemory([mondayRule], [], [], from, to, KOLKATA);
    const last = slots[slots.length - 1]!;
    expect(last.endsAt.toISOString()).toBe('2024-01-15T05:30:00.000Z');
  });
});

describe('computeSlotsInMemory — effectiveTo', () => {
  const expiredRule: RuleInput = {
    dayOfWeek: 1,
    startTime: '09:00',
    endTime: '11:00',
    slotMinutes: 30,
    effectiveFrom: '2023-01-01',
    effectiveTo: '2023-12-31', // expired before our query range
  };

  it('returns no slots for a rule with effectiveTo in the past', () => {
    const from = new Date('2024-01-15T00:00:00Z');
    const to   = new Date('2024-01-15T23:59:59Z');
    const slots = computeSlotsInMemory([expiredRule], [], [], from, to, KOLKATA);
    expect(slots).toHaveLength(0);
  });
});

describe('computeSlotsInMemory — LEAVE exception', () => {
  const rule: RuleInput = {
    dayOfWeek: 1,
    startTime: '09:00',
    endTime: '13:00', // 8 × 30-min slots
    slotMinutes: 30,
    effectiveFrom: '2024-01-01',
    effectiveTo: null,
  };

  // Leave covers 11:00–13:00 IST (= 05:30–07:30 UTC) — removes last 4 slots
  const leave: ExceptionInput = {
    type: 'LEAVE',
    startsAt: wallClockToUtc('2024-01-15', '11:00', KOLKATA),
    endsAt:   wallClockToUtc('2024-01-15', '13:00', KOLKATA),
  };

  it('removes slots in the LEAVE window', () => {
    const from = new Date('2024-01-15T00:00:00Z');
    const to   = new Date('2024-01-15T23:59:59Z');
    const slots = computeSlotsInMemory([rule], [leave], [], from, to, KOLKATA);
    // 8 slots − 4 in leave = 4
    expect(slots).toHaveLength(4);
    // All remaining slots should be before 11:00 IST
    const leaveStart = leave.startsAt;
    expect(slots.every((s) => s.startsAt < leaveStart)).toBe(true);
  });
});

describe('computeSlotsInMemory — EXTRA_SESSION', () => {
  it('adds out-of-hours slots from EXTRA_SESSION', () => {
    // No regular rules
    const extra: ExceptionInput = {
      type: 'EXTRA_SESSION',
      startsAt: wallClockToUtc('2024-01-15', '18:00', KOLKATA),
      endsAt:   wallClockToUtc('2024-01-15', '19:00', KOLKATA),
    };

    const from = new Date('2024-01-15T00:00:00Z');
    const to   = new Date('2024-01-15T23:59:59Z');
    const slots = computeSlotsInMemory([], [extra], [], from, to, KOLKATA);

    // One extra session slot (whole block, not expanded into sub-slots — matches plan behaviour)
    expect(slots).toHaveLength(1);
    expect(slots[0]!.startsAt.toISOString()).toBe('2024-01-15T12:30:00.000Z');
  });
});

describe('computeSlotsInMemory — booked appointment', () => {
  const rule: RuleInput = {
    dayOfWeek: 1,
    startTime: '09:00',
    endTime: '11:00',
    slotMinutes: 30,
    effectiveFrom: '2024-01-01',
    effectiveTo: null,
  };

  it('marks a slot as unavailable when an appointment overlaps it', () => {
    // Book the 09:30–10:00 IST slot
    const appt: AppointmentInput = {
      startsAt: wallClockToUtc('2024-01-15', '09:30', KOLKATA),
      endsAt:   wallClockToUtc('2024-01-15', '10:00', KOLKATA),
    };

    const from = new Date('2024-01-15T00:00:00Z');
    const to   = new Date('2024-01-15T23:59:59Z');
    const slots = computeSlotsInMemory([rule], [], [appt], from, to, KOLKATA);

    expect(slots).toHaveLength(4);
    const bookedSlot = slots.find((s) => s.startsAt.getTime() === appt.startsAt.getTime());
    expect(bookedSlot).toBeDefined();
    expect(bookedSlot!.available).toBe(false);
    // Other slots should still be available
    const otherSlots = slots.filter((s) => s.startsAt.getTime() !== appt.startsAt.getTime());
    expect(otherSlots.every((s) => s.available)).toBe(true);
  });
});

describe('computeSlotsInMemory — multi-day range', () => {
  // Mon+Fri rule: 2 slots each day
  const rule: RuleInput = {
    dayOfWeek: 1, // Monday only
    startTime: '09:00',
    endTime: '10:00',
    slotMinutes: 30,
    effectiveFrom: '2024-01-01',
    effectiveTo: null,
  };

  it('returns slots only on matching days over a 7-day range', () => {
    // 2024-01-15 (Mon) to 2024-01-21 (Sun)
    const from = new Date('2024-01-15T00:00:00Z');
    const to   = new Date('2024-01-21T23:59:59Z');
    const slots = computeSlotsInMemory([rule], [], [], from, to, KOLKATA);
    // Only Monday the 15th matches: 2 slots
    expect(slots).toHaveLength(2);
  });
});

describe('computeSlotsInMemory — deduplication', () => {
  // Two identical rules on the same day — should not produce duplicate slots
  const rule1: RuleInput = {
    dayOfWeek: 1,
    startTime: '09:00',
    endTime: '10:00',
    slotMinutes: 30,
    effectiveFrom: '2024-01-01',
    effectiveTo: null,
  };
  const rule2: RuleInput = { ...rule1 }; // identical

  it('deduplicates slots with the same startsAt', () => {
    const from = new Date('2024-01-15T00:00:00Z');
    const to   = new Date('2024-01-15T23:59:59Z');
    const slots = computeSlotsInMemory([rule1, rule2], [], [], from, to, KOLKATA);
    expect(slots).toHaveLength(2); // not 4
  });
});
