'use client';

import { LogOutIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { TenantLogo } from '@/components/shared/tenant-logo';
import { Button } from '@/components/ui/button';
import { useLogout } from '@/features/auth/hooks';
import { useBranch } from '@/features/branches/hooks';
import { useTenant } from '@/features/tenant/tenant-provider';
import { cn } from '@/lib/utils';
import { counterNav, isActive } from './nav-items';

export function CounterShell({
  staffName,
  branchId,
  children,
}: {
  staffName: string;
  branchId: string | null;
  children: ReactNode;
}) {
  const tenant = useTenant();
  const branch = useBranch(branchId);
  const pathname = usePathname();
  const onLogout = useLogout();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex print:hidden flex-wrap items-center gap-x-6 gap-y-2 border-b bg-card px-4 py-2">
        <div className="flex min-w-0 items-center gap-3">
          <TenantLogo name={tenant.name} logoUrl={tenant.logoUrl} className="size-10" />
          <div className="min-w-0">
            <p className="truncate font-heading text-sm font-bold">{tenant.name}</p>
            {branch.data && <p className="truncate text-xs text-ink-muted">{branch.data.name}</p>}
          </div>
        </div>
        <nav aria-label="Counter" className="order-last flex w-full gap-1 overflow-x-auto md:order-none md:w-auto md:flex-1 md:justify-center">
          {counterNav.map((item) => {
            const active = isActive(item, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-12 items-center gap-2 whitespace-nowrap rounded-[10px] border-b-[3px] border-transparent px-4 text-base font-medium text-ink-muted hover:bg-surface-sunken',
                  active && 'border-saffron bg-surface-sunken text-foreground',
                )}
              >
                <item.icon className="size-4" strokeWidth={1.75} /> {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <span className="max-w-40 truncate text-sm text-ink-muted">{staffName}</span>
          <Button variant="ghost" className="min-h-12 px-3" onClick={() => void onLogout()}>
            <LogOutIcon className="size-4" /> Sign out
          </Button>
        </div>
      </header>
      <main className="flex-1 p-4 md:p-6">{children}</main>
    </div>
  );
}
