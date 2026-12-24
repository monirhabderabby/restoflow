import { addDays } from '@/features/bookings/time';
import type { Period } from './api';

/** The date one period earlier or later. Months go via the 1st, so 31 Jan + 1 is February. */
export function shiftDate(date: string, period: Period, step: 1 | -1): string {
  if (period === 'day') return addDays(date, step);
  if (period === 'week') return addDays(date, 7 * step);
  const [year = 0, month = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + step, 1)).toISOString().slice(0, 10);
}

/** Whole-percent shares for labels; "<1%" rather than 0 for a method that did take money. */
export function shareLabel(part: number, whole: number): string {
  if (part <= 0 || whole <= 0) return '0%';
  const pct = (part / whole) * 100;
  return pct < 1 ? '<1%' : `${Math.round(pct)}%`;
}
