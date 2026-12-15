'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { TenantLogo } from '@/components/shared/tenant-logo';
import { useTenant } from '@/features/tenant/tenant-provider';
import { useMe } from './hooks';
import { LoginForm } from './login-form';
import { homePath, isAppRole } from './role-routing';

/** Split layout (design.md §9): tenant identity on the ink panel so every deployment looks different. */
export function LoginScreen() {
  const tenant = useTenant();
  const router = useRouter();
  const { data } = useMe();
  const role = data?.user.role;

  useEffect(() => {
    if (role && isAppRole(role)) router.replace(homePath(role));
  }, [role, router]);

  return (
    <main className="grid min-h-screen md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
      <section className="flex flex-col justify-between gap-10 bg-sidebar p-8 text-sidebar-foreground md:p-12">
        <TenantLogo name={tenant.name} logoUrl={tenant.logoUrl} className="size-14" />
        <div>
          <h1 className="text-4xl font-bold leading-tight">{tenant.name}</h1>
          {tenant.slogan && <p className="mt-3 max-w-md text-lg text-sidebar-foreground/80">{tenant.slogan}</p>}
        </div>
        <p className="text-sm text-sidebar-foreground/60">{tenant.hqAddress}</p>
      </section>
      <section className="flex items-center justify-center p-6 md:p-12">
        <div className="w-full max-w-sm rounded-2xl border bg-card p-8 shadow-[0_8px_24px_-8px_rgba(27,23,20,.18)]">
          <h2 className="text-2xl font-bold">Sign in</h2>
          <p className="mb-6 mt-1 text-sm text-ink-muted">Staff access for {tenant.name}.</p>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
