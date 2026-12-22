import { describe, expect, it } from 'vitest';
import { addDays, businessDate, dhakaParts, formatDay, formatWindow, formatWindowShort, hourLabel, timelineRange, windowFromForm } from './time';

describe('booking time helpers (Asia/Dhaka)', () => {
  it('dhakaParts shifts UTC to Dhaka wall clock', () => {
    expect(dhakaParts('2026-12-22T13:30:00Z')).toEqual({ date: '2026-12-22', time: '19:30' });
    expect(dhakaParts('2026-12-22T19:15:00Z')).toEqual({ date: '2026-12-23', time: '01:15' });
  });

  it('businessDate: before the cutoff it is still the previous day', () => {
    expect(businessDate(new Date('2026-12-22T19:30:00Z'), 4)).toBe('2026-12-22'); // 1:30 am Dhaka on the 23rd
    expect(businessDate(new Date('2026-12-22T22:30:00Z'), 4)).toBe('2026-12-23'); // 4:30 am
    expect(businessDate(new Date('2026-12-22T19:30:00Z'), 0)).toBe('2026-12-23');
  });

  it('addDays crosses months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('windowFromForm: plain evening, past midnight, after-midnight start, no end', () => {
    expect(windowFromForm('2026-12-22', '19:00', '20:30', 4)).toEqual({
      startAt: '2026-12-22T19:00:00+06:00',
      endAt: '2026-12-22T20:30:00+06:00',
    });
    expect(windowFromForm('2026-12-22', '23:00', '00:30', 4).endAt).toBe('2026-12-23T00:30:00+06:00');
    expect(windowFromForm('2026-12-22', '01:00', '02:00', 4)).toEqual({
      startAt: '2026-12-23T01:00:00+06:00',
      endAt: '2026-12-23T02:00:00+06:00',
    });
    expect(windowFromForm('2026-12-22', '12:00', '', 4)).toEqual({ startAt: '2026-12-22T12:00:00+06:00' });
  });

  it('labels', () => {
    expect(formatWindow({ startAt: '2026-12-22T13:00:00Z', endAt: '2026-12-22T14:30:00Z' })).toBe('7:00 pm – 8:30 pm');
    expect(formatDay('2026-12-22')).toBe('Tue, 22 Dec 2026');
    expect(formatWindowShort({ startAt: '2026-12-22T15:00:00+06:00', endAt: '2026-12-22T16:30:00+06:00' })).toBe('3:00–4:30 pm');
    expect(formatWindowShort({ startAt: '2026-12-22T11:30:00+06:00', endAt: '2026-12-22T13:00:00+06:00' })).toBe('11:30 am–1:00 pm');
    expect([hourLabel(0), hourLabel(11), hourLabel(12), hourLabel(25)]).toEqual(['12 am', '11 am', '12 pm', '1 am']);
  });

  it('timelineRange: 11 am – midnight by default, widened to fit bookings', () => {
    const r = timelineRange('2026-12-22', 4, []);
    expect([r.fromHour, r.toHour]).toEqual([7, 20]); // hours after the 4 am cutoff
    const wide = timelineRange('2026-12-22', 4, [
      { startAt: '2026-12-22T09:00:00+06:00', endAt: '2026-12-22T10:00:00+06:00' },
      { startAt: '2026-12-23T00:30:00+06:00', endAt: '2026-12-23T02:00:00+06:00' },
    ]);
    expect([wide.fromHour, wide.toHour]).toEqual([5, 22]);
  });
});
