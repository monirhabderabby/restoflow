import { describe, expect, it } from 'vitest';
import { initials } from '@/components/shared/staff-avatar';
import { emptyStaffForm, staffFormSchema, toCreateBody, toUpdateBody, type StaffFormValues } from './schemas';

const base = (over: Partial<StaffFormValues> = {}): StaffFormValues => ({
  ...emptyStaffForm('GENERAL', 'b1'),
  name: 'Karim Chef',
  ...over,
});

describe('staffFormSchema', () => {
  it('GENERAL needs no credentials', () => {
    expect(staffFormSchema.safeParse(base()).success).toBe(true);
  });

  it('COUNTER requires a valid email and a 10+ character password', () => {
    const r = staffFormSchema.safeParse(base({ type: 'COUNTER', email: 'nope', password: 'short' }));
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path.join('.')).sort()).toEqual(['email', 'password']);
    expect(staffFormSchema.safeParse(base({ type: 'COUNTER', email: 'c@x.com', password: 'long-enough-1' })).success).toBe(true);
  });

  it('validates optional phone and lengths', () => {
    expect(staffFormSchema.safeParse(base({ phone: 'abc' })).success).toBe(false);
    expect(staffFormSchema.safeParse(base({ phone: '+880 1711-000000' })).success).toBe(true);
    expect(staffFormSchema.safeParse(base({ designation: 'x' })).success).toBe(false);
    expect(staffFormSchema.safeParse(base({ name: ' ' })).success).toBe(false);
  });
});

describe('request bodies', () => {
  it('create: GENERAL never sends credentials, even if typed before switching type', () => {
    const body = toCreateBody(base({ email: 'typed@x.com', password: 'typed-password' }));
    expect(body).not.toHaveProperty('credentials');
    expect(body).toMatchObject({ type: 'GENERAL', branchId: 'b1', name: 'Karim Chef', phone: undefined });
  });

  it('create: COUNTER sends lower-cased email + password; blanks are omitted', () => {
    const body = toCreateBody(base({ type: 'COUNTER', email: ' Cash@X.com ', password: 'long-enough-1', designation: '  ' }));
    expect(body.credentials).toEqual({ email: 'cash@x.com', password: 'long-enough-1' });
    expect(body.designation).toBeUndefined();
  });

  it('update: only profile fields; blanks become null so they clear', () => {
    const body = toUpdateBody(base({ phone: '', notes: ' Night shift ', avatarUrl: null }));
    expect(body).toEqual({ name: 'Karim Chef', phone: null, homeAddress: null, designation: null, notes: 'Night shift', avatarUrl: null });
    expect(body).not.toHaveProperty('type');
    expect(body).not.toHaveProperty('branchId');
  });
});

describe('initials', () => {
  it('uses first and last word', () => {
    expect(initials('Rahim Uddin Ahmed')).toBe('RA');
    expect(initials('karim')).toBe('K');
    expect(initials('  ')).toBe('?');
  });
});
