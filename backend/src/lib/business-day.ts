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

export type Period = 'day' | 'week' | 'month';

export type PeriodWindow = {
  start: Date;
  /** Exclusive. */
  end: Date;
  /** First and last business day covered, both inclusive (YYYY-MM-DD). */
  firstDay: string;
  lastDay: string;
};

const toDate = (utcMidnight: number): string => new Date(utcMidnight).toISOString().slice(0, 10);

/** The business day an instant belongs to: before the cutoff hour it is still the day before. */
export function businessDateOf(at: Date, cutoffHour: number): string {
  return toDate(at.getTime() + DHAKA_OFFSET_MS - cutoffHour * 60 * 60 * 1000);
}

function daysOf(period: Period, date: string): { firstDay: string; lastDay: string } {
  const day = Date.parse(`${date}T00:00:00.000Z`);
  if (Number.isNaN(day)) throw new RangeError(`Invalid date: ${date}`);
  if (period === 'day') return { firstDay: date, lastDay: date };
  const d = new Date(day);
  if (period === 'week') {
    // Q-003: weeks start on Saturday (getUTCDay() 6).
    const first = day - ((d.getUTCDay() + 1) % 7) * DAY_MS;
    return { firstDay: toDate(first), lastDay: toDate(first + 6 * DAY_MS) };
  }
  const [y, m] = [d.getUTCFullYear(), d.getUTCMonth()];
  return { firstDay: toDate(Date.UTC(y, m, 1)), lastDay: toDate(Date.UTC(y, m + 1, 0)) };
}

/** The business day, Saturday-to-Friday week or calendar month containing business day `date`. */
export function periodWindow(period: Period, date: string, cutoffHour: number): PeriodWindow {
  const { firstDay, lastDay } = daysOf(period, date);
  return {
    start: businessDayWindow(firstDay, cutoffHour).start,
    end: businessDayWindow(lastDay, cutoffHour).end,
    firstDay,
    lastDay,
  };
}
