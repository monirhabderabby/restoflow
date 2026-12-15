/** 0 -> "12:00 AM", 4 -> "4:00 AM", 13 -> "1:00 PM". */
export function hourLabel(hour: number, minutes = 0): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minutes).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Plain-language explanation of the business-day cutoff (Asia/Dhaka time). */
export function describeCutoff(hour: number): string {
  if (hour === 0) return 'Each business day matches the calendar day, starting at midnight.';
  return `Each business day runs from ${hourLabel(hour)} to ${hourLabel(hour)} the next day. A sale at 12:30 AM belongs to the previous business day when the cutoff is ${hourLabel(hour)}.`;
}

export const CUTOFF_HOURS: readonly number[] = Array.from({ length: 24 }, (_, h) => h);
