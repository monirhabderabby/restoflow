import { describe, expect, it } from 'vitest';
import { formatMoney, parseTaka, toTakaInput } from './money';

describe('formatMoney', () => {
  it('formats poisha as taka with grouping and two decimals', () => {
    expect(formatMoney(123450)).toBe('৳1,234.50');
    expect(formatMoney(0)).toBe('৳0.00');
    expect(formatMoney(5)).toBe('৳0.05');
    expect(formatMoney(123456789)).toBe('৳1,234,567.89');
    expect(formatMoney(-1200)).toBe('-৳12.00');
  });
  it('rejects non-integers', () => {
    expect(() => formatMoney(1.5)).toThrow(RangeError);
  });
});

describe('parseTaka', () => {
  it('parses taka text to integer poisha without float drift', () => {
    expect(parseTaka('250')).toBe(25000);
    expect(parseTaka('250.5')).toBe(25050);
    expect(parseTaka('0.1')).toBe(10);
    expect(parseTaka('19.99')).toBe(1999);
    expect(parseTaka(' 1,234.50 ')).toBe(123450);
    expect(parseTaka('7.')).toBe(700);
  });
  it('rejects negatives, 3+ decimals and junk', () => {
    for (const bad of ['', '-5', '1.234', 'abc', '1e3', '.5']) expect(parseTaka(bad)).toBeNull();
  });
  it('round-trips with toTakaInput', () => {
    expect(toTakaInput(25050)).toBe('250.50');
    expect(parseTaka(toTakaInput(1999))).toBe(1999);
  });
});
