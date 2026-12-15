'use client';

import type { ReactNode } from 'react';
import { SessionGate } from '@/features/auth/session-gate';
import { AdminShell } from '@/components/shell/admin-shell';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <SessionGate>{(user) => <AdminShell email={user.email}>{children}</AdminShell>}</SessionGate>;
}
