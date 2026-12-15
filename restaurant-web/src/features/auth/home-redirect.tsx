'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { BootScreen } from '@/features/tenant/boot-screen';
import { isSignedOutError, useMe } from './hooks';
import { homePath, isAppRole } from './role-routing';

export function HomeRedirect() {
  const router = useRouter();
  const { data, error } = useMe();
  const role = data?.user.role;
  const target = role && isAppRole(role) ? homePath(role) : isSignedOutError(error) || role ? '/login' : null;

  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  return <BootScreen />;
}
