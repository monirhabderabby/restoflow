import { describe, expect, it } from 'vitest';
import { describeCutoff, hourLabel } from './cutoff';

describe('hourLabel', () => {
  it.each([
    [0, '12:00 AM'],
    [4, '4:00 AM'],
    [12, '12:00 PM'],
    [13, '1:00 PM'],
    [23, '11:00 PM'],
  ])('%i -> %s', (h, label) => expect(hourLabel(h)).toBe(label));
  it('formats minutes', () => expect(hourLabel(0, 30)).toBe('12:30 AM'));
});

describe('describeCutoff', () => {
  it('explains the default cutoff with the 12:30 AM example', () => {
    expect(describeCutoff(4)).toContain('A sale at 12:30 AM belongs to the previous business day when the cutoff is 4:00 AM');
  });
  it('midnight cutoff = calendar day', () => {
    expect(describeCutoff(0)).toMatch(/calendar day/);
  });
});
