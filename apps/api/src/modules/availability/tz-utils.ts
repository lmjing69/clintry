/**
 * Timezone utility helpers for slot computation.
 *
 * Separated from slots.service.ts so they can be imported in tests
 * without triggering the database client (which requires env vars).
 */

/**
 * Convert a wall-clock date+time in a given timezone to a UTC Date.
 *
 * Algorithm:
 *   1. Treat the target wall-clock time as if it were UTC (naïve UTC).
 *   2. Ask Intl.DateTimeFormat what local time corresponds to that naïve UTC.
 *   3. Compute the offset: naïveUTC − localAsUTC = timezone offset.
 *   4. Return naïveUTC − offset (i.e., the real UTC moment that equals wall-clock in TZ).
 *
 * This is correct for any fixed-offset timezone and handles DST correctly
 * because it computes the offset from the actual point in time.
 */
export function wallClockToUtc(dateStr: string, timeStr: string, tz: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = timeStr.split(':').map(Number);

  // Step 1: naïve UTC (pretend this wall-clock is UTC)
  const naiveUtc = new Date(Date.UTC(year!, month! - 1, day!, hour!, minute!, 0, 0));

  // Step 2: ask the timezone what local time this UTC moment produces
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  }).formatToParts(naiveUtc);

  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? '0');

  let localHour = get('hour');
  if (localHour === 24) localHour = 0; // Intl edge-case at midnight

  const localAsUtcMs = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    localHour,
    get('minute'),
    0,
    0,
  );

  // Step 3: offset in ms
  const offsetMs = localAsUtcMs - naiveUtc.getTime();

  // Step 4: real UTC = naïveUTC − offset
  return new Date(naiveUtc.getTime() - offsetMs);
}

/**
 * Returns the date string (YYYY-MM-DD) and day-of-week (0=Sun…6=Sat)
 * for the given UTC moment in the given timezone.
 */
export function getLocalDate(utcDate: Date, tz: string): { dateStr: string; dayOfWeek: number } {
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

  const dowMap: Record<string, number> = {
    Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
  };

  return {
    dateStr: `${year}-${month}-${day}`,
    dayOfWeek: dowMap[dow] ?? 0,
  };
}
