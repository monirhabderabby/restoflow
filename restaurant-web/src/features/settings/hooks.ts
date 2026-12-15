'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from './api';

const KEY = ['tenant-settings'] as const;

export const useTenantSettings = () => useQuery({ queryKey: KEY, queryFn: api.getSettings });

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.updateSettings,
    onSuccess: (data) => qc.setQueryData(KEY, data),
  });
}
