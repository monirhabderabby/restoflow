'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from './api';

const KEY = ['tables'] as const;

export const useTables = (branchId: string | null) =>
  useQuery({
    queryKey: [...KEY, branchId],
    queryFn: () => api.listTables(branchId ?? ''),
    enabled: branchId !== null,
  });

function useInvalidatingMutation<TVars>(fn: (vars: TVars) => Promise<api.DiningTable>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
}

export const useCreateTable = () =>
  useInvalidatingMutation(({ branchId, body }: { branchId: string; body: api.CreateTableBody }) =>
    api.createTable(branchId, body),
  );
export const useUpdateTable = () =>
  useInvalidatingMutation(({ id, body }: { id: string; body: api.UpdateTableBody }) => api.updateTable(id, body));
