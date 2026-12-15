import { describe, expect, it } from 'vitest';
import { branchFormSchema, suggestPrefix } from './schemas';

const base = { name: 'Gulshan', address: 'Gulshan 2, Dhaka', phone: '', receiptPrefix: 'gul' };

describe('branchFormSchema', () => {
  it('upper-cases the prefix and accepts an empty phone', () => {
    const r = branchFormSchema.parse(base);
    expect(r.receiptPrefix).toBe('GUL');
    expect(r.phone).toBe('');
  });
  it.each(['G', 'GULSHN', 'G1L', 'GU L'])('rejects prefix %s', (receiptPrefix) => {
    expect(branchFormSchema.safeParse({ ...base, receiptPrefix }).success).toBe(false);
  });
  it('validates phone format when present', () => {
    expect(branchFormSchema.safeParse({ ...base, phone: '+880 1711-000000' }).success).toBe(true);
    expect(branchFormSchema.safeParse({ ...base, phone: 'call me' }).success).toBe(false);
  });
});

describe('suggestPrefix', () => {
  it('takes the first three letters, ignoring digits and spaces', () => {
    expect(suggestPrefix('Gulshan 2')).toBe('GUL');
    expect(suggestPrefix('Mirpur-10')).toBe('MIR');
    expect(suggestPrefix('12')).toBe('');
  });
});
