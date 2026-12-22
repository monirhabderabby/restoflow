'use client';

import type { ReactNode } from 'react';
import { SessionGate } from '@/features/auth/session-gate';
import { CounterShell } from '@/components/shell/counter-shell';

export default function CounterLayout({ children }: { children: ReactNode }) {
  return <SessionGate>{(user) => <CounterShell staffName={user.name ?? user.email} branchId={user.branchId}>{children}</CounterShell>}</SessionGate>;
}
