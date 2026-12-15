import { describe, expect, it } from 'vitest';
import { areaOf, canAccess, homePath, isAppRole } from './role-routing';

describe('role routing', () => {
  it('sends each role to its own workspace', () => {
    expect(homePath('ADMIN')).toBe('/admin');
    expect(homePath('COUNTER')).toBe('/counter');
  });
  it('rejects the platform role in restaurant-web', () => {
    expect(isAppRole('SUPER_ADMIN')).toBe(false);
    expect(isAppRole('ADMIN')).toBe(true);
  });
  it('classifies areas without matching lookalike prefixes', () => {
    expect(areaOf('/admin/finance')).toBe('admin');
    expect(areaOf('/counter')).toBe('counter');
    expect(areaOf('/administrator')).toBe('public');
    expect(areaOf('/login')).toBe('public');
  });
  it('allows only the matching area', () => {
    expect(canAccess('/admin/staff', 'ADMIN')).toBe(true);
    expect(canAccess('/admin/staff', 'COUNTER')).toBe(false);
    expect(canAccess('/counter/orders', 'ADMIN')).toBe(false);
    expect(canAccess('/counter/orders', 'COUNTER')).toBe(true);
    expect(canAccess('/login', 'COUNTER')).toBe(true);
  });
});
