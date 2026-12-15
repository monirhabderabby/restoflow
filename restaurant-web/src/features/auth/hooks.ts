'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { ApiError } from '@/lib/api-client';
import { logout, me } from './api';

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: me, retry: false, staleTime: 60_000 });
}

/** 401 = no session; 403 = session belongs to another tenant (shared localhost cookie). Both mean "sign in here". */
export function isSignedOutError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

export function useLogout(): () => Promise<void> {
  const router = useRouter();
  const qc = useQueryClient();
  return async () => {
    await logout().catch(() => undefined);
    qc.clear();
    router.replace('/login');
  };
}
