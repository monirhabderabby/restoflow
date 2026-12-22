/** Restaurants run on Dhaka time (UTC+06:00, no daylight saving). */
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The business day named `date` (YYYY-MM-DD) runs from `cutoffHour`:00 Dhaka time that day to
 * the same time the next day, so a 1 am sale or booking belongs to the evening before.
 * `end` is exclusive.
 */
export function businessDayWindow(date: string, cutoffHour: number): { start: Date; end: Date } {
  const midnightUtc = Date.parse(`${date}T00:00:00.000Z`);
  if (Number.isNaN(midnightUtc)) throw new RangeError(`Invalid date: ${date}`);
  const start = midnightUtc - DHAKA_OFFSET_MS + cutoffHour * 60 * 60 * 1000;
  return { start: new Date(start), end: new Date(start + DAY_MS) };
}
