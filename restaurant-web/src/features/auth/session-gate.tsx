'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { BootScreen } from '@/features/tenant/boot-screen';
import { ErrorCard } from '@/components/shared/error-card';
import { ForbiddenPage } from './forbidden-page';
import { isSignedOutError, useMe } from './hooks';
import { canAccess, homePath, isAppRole, type AppRole } from './role-routing';
import type { SessionUser } from './api';

type Props = { children: (user: SessionUser & { role: AppRole }) => ReactNode };

/** Loads /auth/me and enforces the role area. UX only; every API call is still authorised server-side. */
export function SessionGate({ children }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { data, error, isLoading, refetch } = useMe();
  const user = data?.user;
  const appUser = user && isAppRole(user.role) ? { ...user, role: user.role } : null;
  const signedOut = isSignedOutError(error) || (user !== undefined && !appUser);

  useEffect(() => {
    if (signedOut) router.replace('/login');
  }, [signedOut, router]);

  const forbidden = appUser !== null && !canAccess(pathname, appUser.role);
  const role = appUser?.role;
  useEffect(() => {
    if (!forbidden || !role) return;
    const t = setTimeout(() => router.replace(homePath(role)), 2500);
    return () => clearTimeout(t);
  }, [forbidden, role, router]);

  if (error && !signedOut) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <ErrorCard message="We couldn't load your session." onRetry={() => void refetch()} />
      </div>
    );
  }
  if (isLoading || !appUser || signedOut) return <BootScreen />;
  if (forbidden) return <ForbiddenPage home={homePath(appUser.role)} />;
  return <>{children(appUser)}</>;
}
