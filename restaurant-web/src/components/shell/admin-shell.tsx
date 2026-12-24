'use client';

import { LogOutIcon, MenuIcon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { TenantLogo } from '@/components/shared/tenant-logo';
import { Button } from '@/components/ui/button';
import { useLogout } from '@/features/auth/hooks';
import { useTenant } from '@/features/tenant/tenant-provider';
import { cn } from '@/lib/utils';
import { adminNav, isActive } from './nav-items';

function NavList({ onNavigate, compact }: { onNavigate?: () => void; compact?: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {adminNav.map((item) => {
        const active = isActive(item, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            title={item.label}
            className={cn(
              'flex items-center gap-3 rounded-lg border-l-[3px] border-transparent px-3 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:outline-2 focus-visible:outline-saffron',
              active && 'border-saffron bg-sidebar-accent text-sidebar-foreground',
              compact && 'justify-center px-2',
            )}
          >
            <item.icon className="size-4 shrink-0" strokeWidth={1.75} />
            <span className={cn(compact && 'sr-only')}>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function Identity({ compact }: { compact?: boolean }) {
  const tenant = useTenant();
  return (
    <div className="flex min-w-0 items-center gap-3">
      <TenantLogo name={tenant.name} logoUrl={tenant.logoUrl} className="size-10" />
      <div className={cn('min-w-0', compact && 'hidden')}>
        <p className="truncate font-heading text-sm font-bold">{tenant.name}</p>
        {tenant.slogan && <p className="truncate text-xs text-sidebar-foreground/60">{tenant.slogan}</p>}
      </div>
    </div>
  );
}

export function AdminShell({ email, children }: { email: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const onLogout = useLogout();

  const signOut = (
    <Button
      variant="ghost"
      size="sm"
      className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
      onClick={() => void onLogout()}
    >
      <LogOutIcon className="size-4" /> <span className="md:max-[1101px]:sr-only">Sign out</span>
    </Button>
  );

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="sticky top-0 hidden h-screen shrink-0 flex-col gap-6 bg-sidebar p-4 text-sidebar-foreground md:flex min-[1101px]:w-58 max-[1101px]:w-14 max-[1101px]:items-center max-[1101px]:px-2">
        <div className="max-[1101px]:hidden"><Identity /></div>
        <div className="min-[1101px]:hidden"><Identity compact /></div>
        <div className="max-[1101px]:hidden flex-1"><NavList /></div>
        <div className="min-[1101px]:hidden flex-1"><NavList compact /></div>
        <div className="space-y-1">
          <p className="truncate px-3 text-xs text-sidebar-foreground/60 max-[1101px]:hidden">{email}</p>
          {signOut}
        </div>
      </aside>

      <header className="flex items-center justify-between bg-sidebar p-3 text-sidebar-foreground md:hidden">
        <Identity />
        <Button variant="ghost" size="icon" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)} className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground">
          <MenuIcon />
        </Button>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-foreground/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 space-y-4 rounded-t-2xl bg-sidebar p-4 text-sidebar-foreground">
            <div className="flex items-center justify-between">
              <p className="truncate text-xs text-sidebar-foreground/60">{email}</p>
              <Button variant="ghost" size="icon" aria-label="Close menu" onClick={() => setOpen(false)} className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground">
                <XIcon />
              </Button>
            </div>
            <NavList onNavigate={() => setOpen(false)} />
            {signOut}
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
    </div>
  );
}
