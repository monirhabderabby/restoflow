import { describe, expect, it } from 'vitest';
import { businessDateOf, periodWindow } from '../src/lib/business-day.js';

const range = (w: { start: Date; end: Date }) => [w.start.toISOString(), w.end.toISOString()];

describe('businessDateOf', () => {
  it('changes exactly at the cutoff hour, Dhaka time', () => {
    expect(businessDateOf(new Date('2026-12-23T00:30:00+06:00'), 4)).toBe('2026-12-22');
    expect(businessDateOf(new Date('2026-12-23T03:59:59.999+06:00'), 4)).toBe('2026-12-22');
    expect(businessDateOf(new Date('2026-12-23T04:00:00+06:00'), 4)).toBe('2026-12-23');
    expect(businessDateOf(new Date('2026-12-23T00:30:00+06:00'), 0)).toBe('2026-12-23');
    expect(businessDateOf(new Date('2027-01-01T01:00:00+06:00'), 4)).toBe('2026-12-31');
  });
});

describe('periodWindow', () => {
  it('day: cutoff to cutoff', () => {
    expect(range(periodWindow('day', '2026-12-22', 4))).toEqual([
      '2026-12-21T22:00:00.000Z',
      '2026-12-22T22:00:00.000Z',
    ]);
  });

  it('week: Saturday to Friday for every day in it (Q-003)', () => {
    // 19 Dec 2026 is a Saturday.
    for (const d of ['19', '20', '21', '22', '23', '24', '25']) {
      const w = periodWindow('week', `2026-12-${d}`, 4);
      expect([w.firstDay, w.lastDay], d).toEqual(['2026-12-19', '2026-12-25']);
    }
    expect(periodWindow('week', '2026-12-18', 4).firstDay).toBe('2026-12-12');
    expect(periodWindow('week', '2027-01-01', 4)).toMatchObject({
      firstDay: '2026-12-26',
      lastDay: '2027-01-01',
    });
  });

  it('month: 1st at the cutoff to the next 1st at the cutoff', () => {
    expect(range(periodWindow('month', '2026-12-31', 4))).toEqual([
      '2026-11-30T22:00:00.000Z',
      '2026-12-31T22:00:00.000Z',
    ]);
    expect(periodWindow('month', '2028-02-10', 4).lastDay).toBe('2028-02-29');
    expect(periodWindow('month', '2027-02-10', 0).lastDay).toBe('2027-02-28');
  });

  it('adjacent periods touch without a gap or overlap', () => {
    const pairs = [
      ['day', '2026-12-22', '2026-12-23'],
      ['week', '2026-12-22', '2026-12-29'],
      ['month', '2026-12-22', '2027-01-22'],
    ] as const;
    for (const [p, a, b] of pairs) {
      expect(periodWindow(p, a, 4).end).toEqual(periodWindow(p, b, 4).start);
    }
  });

  it('rejects an invalid date', () => {
    expect(() => periodWindow('week', 'nope', 4)).toThrow(RangeError);
  });
});
