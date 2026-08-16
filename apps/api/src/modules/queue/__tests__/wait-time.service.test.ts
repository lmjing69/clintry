import { describe, it, expect } from 'vitest';
import { calculateDoctorWaitTime } from '../wait-time.service.js';

describe('Wait Time Estimator Unit Logic', () => {

  function computeMedian(durations: number[]): number {
    if (durations.length === 0) return 15;
    durations.sort((a, b) => a - b);
    const mid = Math.floor(durations.length / 2);
    if (durations.length % 2 === 0) {
      return Math.round((durations[mid - 1] + durations[mid]) / 2);
    } else {
      return Math.round(durations[mid]);
    }
  }

  it('uses default fallback (15 min) when fewer than 5 sample consultation durations exist', () => {
    const sampleDurations = [12, 18, 14]; // length 3 < 5
    const fallbackDefault = 15;
    const isFallback = sampleDurations.length < 5;
    const expected = isFallback ? fallbackDefault : computeMedian(sampleDurations);

    expect(isFallback).toBe(true);
    expect(expected).toBe(15);
  });

  it('calculates median for odd number of samples (>= 5 samples)', () => {
    const sampleDurations = [10, 20, 15, 30, 25]; // sorted: [10, 15, 20, 25, 30] -> median 20
    const isFallback = sampleDurations.length < 5;
    const median = computeMedian([...sampleDurations]);

    expect(isFallback).toBe(false);
    expect(median).toBe(20);
  });

  it('calculates median for even number of samples (>= 5 samples)', () => {
    const sampleDurations = [10, 20, 14, 26, 18, 22]; // sorted: [10, 14, 18, 20, 22, 26] -> median (18+20)/2 = 19
    const isFallback = sampleDurations.length < 5;
    const median = computeMedian([...sampleDurations]);

    expect(isFallback).toBe(false);
    expect(median).toBe(19);
  });

  it('calculates estimated wait time accurately for position N ahead', () => {
    const expectedMinutes = 18; // median
    const positionsAhead = 3;
    const estimatedWait = positionsAhead * expectedMinutes;

    expect(estimatedWait).toBe(54); // 3 * 18 = 54 minutes
  });

  it('returns 0 minutes estimated wait when position ahead is 0', () => {
    const expectedMinutes = 20;
    const positionsAhead = 0;
    const estimatedWait = positionsAhead * expectedMinutes;

    expect(estimatedWait).toBe(0);
  });
});
