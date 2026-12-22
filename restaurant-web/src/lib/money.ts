/** Money is integer poisha everywhere (1 taka = 100 poisha); these helpers never use float maths on amounts. */

const grouping = new Intl.NumberFormat('en-BD', { maximumFractionDigits: 0 });

/** 123450 -> "৳1,234.50"; negatives keep the sign ("-৳12.00"). */
export function formatMoney(minor: number): string {
  if (!Number.isSafeInteger(minor)) throw new RangeError('Money must be an integer number of poisha');
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  const taka = Math.trunc(abs / 100);
  const poisha = String(abs % 100).padStart(2, '0');
  return `${sign}৳${grouping.format(taka)}.${poisha}`;
}

/** "1234.5" -> 123450 (taka text to poisha). Parsed as a string so "0.1" never becomes 10.000000000000002. */
export function parseTaka(input: string): number | null {
  const m = /^(\d{1,9})(?:\.(\d{0,2}))?$/.exec(input.trim().replace(/,/g, ''));
  if (!m) return null;
  const [, whole, frac = ''] = m;
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

/** 123450 -> "1234.50", for prefilling a taka input. */
export function toTakaInput(minor: number): string {
  return `${Math.trunc(minor / 100)}.${String(minor % 100).padStart(2, '0')}`;
}

/** Adds poisha amounts; refuses anything that is not a safe integer. */
export function sumMinor(values: readonly number[]): number {
  const total = values.reduce((acc, v) => {
    if (!Number.isSafeInteger(v)) throw new RangeError('Money must be an integer number of poisha');
    return acc + v;
  }, 0);
  if (!Number.isSafeInteger(total)) throw new RangeError('Total is too large');
  return total;
}
