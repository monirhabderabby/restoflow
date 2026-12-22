/** Booking times are Dhaka wall-clock (UTC+06:00, no daylight saving). */
const OFFSET_MS = 6 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
export const DEFAULT_DURATION_MIN = 90;

const pad = (n: number): string => String(n).padStart(2, '0');

/** Dhaka calendar date + 24 h time of an instant: { date: '2026-12-22', time: '19:30' }. */
export function dhakaParts(at: Date | string): { date: string; time: string } {
  const shifted = new Date(new Date(at).getTime() + OFFSET_MS);
  return {
    date: shifted.toISOString().slice(0, 10),
    time: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`,
  };
}

/** Business day that `now` falls in: before the cutoff hour it is still the previous day. */
export function businessDate(now: Date, cutoffHour: number): string {
  return dhakaParts(new Date(now.getTime() - cutoffHour * HOUR_MS)).date;
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Dhaka date + "HH:mm" → ISO with offset, the format the API expects. */
export const toIso = (date: string, time: string): string => `${date}T${time}:00+06:00`;

/** Minutes since midnight of "HH:mm". */
export const minutesOf = (time: string): number => {
  const [h = '0', m = '0'] = time.split(':');
  return Number(h) * 60 + Number(m);
};

/**
 * Form times → API window. The date is the business day; a start before the cutoff hour
 * (e.g. 1:00 am) is the next calendar morning. An end at or before the start runs past
 * midnight (23:00–00:30). No end → the server applies 90 minutes.
 */
export function windowFromForm(
  date: string,
  start: string,
  end: string,
  cutoffHour: number,
): { startAt: string; endAt?: string } {
  const startDate = minutesOf(start) < cutoffHour * 60 ? addDays(date, 1) : date;
  const startAt = toIso(startDate, start);
  if (!end) return { startAt };
  const endDate = minutesOf(end) <= minutesOf(start) ? addDays(startDate, 1) : startDate;
  return { startAt, endAt: toIso(endDate, end) };
}

const CLOCK = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dhaka',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
/** "7:30 pm" in Dhaka time. */
export const formatClock = (iso: string): string => CLOCK.format(new Date(iso));
export const formatWindow = (b: { startAt: string; endAt: string }): string =>
  `${formatClock(b.startAt)} – ${formatClock(b.endAt)}`;

/** Compact form for narrow timeline blocks: "9:00–10:30 pm", or "11:30 am–1:00 pm" across noon. */
export function formatWindowShort(b: { startAt: string; endAt: string }): string {
  const [start, startHalf] = formatClock(b.startAt).split(' ');
  const end = formatClock(b.endAt);
  return end.endsWith(` ${startHalf}`) ? `${start}–${end}` : `${start} ${startHalf}–${end}`;
}

const DAY_LABEL = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
/** "2026-12-22" → "Tue, 22 Dec 2026". */
export const formatDay = (date: string): string => DAY_LABEL.format(new Date(`${date}T00:00:00Z`));

/** 24 h hour → "7 pm" / "12 am" for timeline headers. */
export function hourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve} ${h < 12 ? 'am' : 'pm'}`;
}

/**
 * Hours the timeline shows, measured from the business day's start (cutoff). Default view is
 * 11 am to midnight; it widens to fit any booking outside that, never beyond the business day.
 */
export function timelineRange(
  date: string,
  cutoffHour: number,
  bookings: readonly { startAt: string; endAt: string }[],
): { dayStart: number; fromHour: number; toHour: number } {
  const dayStart = Date.parse(toIso(date, `${pad(cutoffHour)}:00`));
  let from = Math.max(0, 11 - cutoffHour);
  let to = 24 - cutoffHour;
  for (const b of bookings) {
    from = Math.min(from, Math.floor((Date.parse(b.startAt) - dayStart) / HOUR_MS));
    to = Math.max(to, Math.ceil((Date.parse(b.endAt) - dayStart) / HOUR_MS));
  }
  return { dayStart, fromHour: Math.max(0, from), toHour: Math.min(24, to) };
}
