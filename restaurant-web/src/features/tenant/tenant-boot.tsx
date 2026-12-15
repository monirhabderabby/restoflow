import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { fetchBranding, type Branding } from './branding';
import { TenantProvider } from './tenant-provider';
import { TenantUnavailable } from './tenant-unavailable';

/** Request-time boot: no stale or partial branding is ever rendered (design.md §6). */
export async function loadBranding(): Promise<Branding | null> {
  await connection();
  try {
    return await fetchBranding();
  } catch {
    return null;
  }
}

export async function TenantBoot({ children }: { children: ReactNode }) {
  const branding = await loadBranding();
  if (!branding) return <TenantUnavailable />;
  return <TenantProvider branding={branding}>{children}</TenantProvider>;
}
