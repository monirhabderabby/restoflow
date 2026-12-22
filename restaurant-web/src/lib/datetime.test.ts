import { describe, expect, it } from 'vitest';
import { formatDhakaDateTime } from './datetime';

describe('formatDhakaDateTime', () => {
  it('shows Asia/Dhaka (+06:00) in 12-hour time', () => {
    expect(formatDhakaDateTime('2026-12-22T10:05:00Z')).toBe('22 Dec 2026, 4:05 pm');
    expect(formatDhakaDateTime('2026-12-22T19:30:00Z')).toBe('23 Dec 2026, 1:30 am');
  });
});
