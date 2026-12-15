'use client';

import { createContext, use, type ReactNode } from 'react';
import type { Branding } from './branding';

const TenantContext = createContext<Branding | null>(null);

export function TenantProvider({ branding, children }: { branding: Branding; children: ReactNode }) {
  return <TenantContext value={branding}>{children}</TenantContext>;
}

export function useTenant(): Branding {
  const branding = use(TenantContext);
  if (!branding) throw new Error('useTenant must be used inside TenantProvider');
  return branding;
}
