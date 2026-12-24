import { describe, expect, it } from 'vitest';
import { shareLabel, shiftDate } from './period';

describe('shiftDate', () => {
  it('moves by a day, a week or a calendar month', () => {
    expect(shiftDate('2026-12-31', 'day', 1)).toBe('2027-01-01');
    expect(shiftDate('2026-12-22', 'week', -1)).toBe('2026-12-15');
    expect(shiftDate('2027-01-31', 'month', 1)).toBe('2027-02-01');
    expect(shiftDate('2027-01-31', 'month', -1)).toBe('2026-12-01');
  });
});

describe('shareLabel', () => {
  it('rounds to whole percent and never hides a small amount', () => {
    expect(shareLabel(1, 3)).toBe('33%');
    expect(shareLabel(1, 100000)).toBe('<1%');
    expect(shareLabel(0, 100)).toBe('0%');
    expect(shareLabel(0, 0)).toBe('0%');
  });
});
