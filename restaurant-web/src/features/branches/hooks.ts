'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from './api';

const KEY = ['branches'] as const;

export const useBranches = (status: api.BranchStatusFilter) =>
  useQuery({ queryKey: [...KEY, status], queryFn: () => api.listBranches(status) });

function useInvalidatingMutation<TVars>(fn: (vars: TVars) => Promise<api.Branch>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
}

export const useCreateBranch = () => useInvalidatingMutation(api.createBranch);
export const useUpdateBranch = () =>
  useInvalidatingMutation(({ id, body }: { id: string; body: api.UpdateBranchBody }) => api.updateBranch(id, body));
export const useSetArchived = () =>
  useInvalidatingMutation(({ id, archived }: { id: string; archived: boolean }) =>
    archived ? api.archiveBranch(id) : api.unarchiveBranch(id),
  );
