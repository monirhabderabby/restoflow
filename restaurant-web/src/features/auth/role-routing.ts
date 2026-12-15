import type { SessionUser } from './api';

export type AppRole = Exclude<SessionUser['role'], 'SUPER_ADMIN'>;
export type Area = 'admin' | 'counter' | 'public';

/** UX routing only — the API is the authority on who may do what. */
export function isAppRole(role: SessionUser['role']): role is AppRole {
  return role === 'ADMIN' || role === 'COUNTER';
}

export function homePath(role: AppRole): '/admin' | '/counter' {
  return role === 'ADMIN' ? '/admin' : '/counter';
}

export function areaOf(pathname: string): Area {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return 'admin';
  if (pathname === '/counter' || pathname.startsWith('/counter/')) return 'counter';
  return 'public';
}

export function canAccess(pathname: string, role: AppRole): boolean {
  const area = areaOf(pathname);
  return area === 'public' || (area === 'admin' ? role === 'ADMIN' : role === 'COUNTER');
}
