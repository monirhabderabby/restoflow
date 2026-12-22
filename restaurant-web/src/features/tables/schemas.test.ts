import { describe, expect, it } from 'vitest';
import { tableFormSchema } from './schemas';

describe('tableFormSchema', () => {
  it('upper-cases the code and coerces capacity', () => {
    expect(tableFormSchema.parse({ code: ' t1 ', capacity: '4', isActive: true })).toEqual({
      code: 'T1',
      capacity: 4,
      isActive: true,
    });
  });
  it('rejects bad codes and capacities', () => {
    for (const code of ['', '-T1', 'T1!', 'ABCDEFGHIJKLM']) {
      expect(tableFormSchema.safeParse({ code, capacity: '4', isActive: true }).success).toBe(false);
    }
    for (const capacity of ['0', '51', '2.5', '', 'x']) {
      expect(tableFormSchema.safeParse({ code: 'T1', capacity, isActive: true }).success).toBe(false);
    }
  });
});
