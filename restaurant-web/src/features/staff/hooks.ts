'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from './api';

const KEY = ['staff'] as const;
// Staff counts on the Branches page change with every staff write.
const BRANCHES_KEY = ['branches'] as const;

export const useStaffList = (filters: api.StaffFilters) =>
  useQuery({
    queryKey: [...KEY, 'list', filters],
    queryFn: () => api.listStaff(filters),
    placeholderData: keepPreviousData,
  });

export const useStaffDetail = (id: string | null) =>
  useQuery({
    queryKey: [...KEY, 'detail', id],
    queryFn: () => api.getStaff(id ?? ''),
    enabled: id !== null,
  });

function useStaffMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: KEY });
      void qc.invalidateQueries({ queryKey: BRANCHES_KEY });
    },
  });
}

export const useCreateStaff = () => useStaffMutation(api.createStaff);
export const useUpdateStaff = () =>
  useStaffMutation(({ id, body }: { id: string; body: api.UpdateStaffBody }) => api.updateStaff(id, body));
export const useTransferStaff = () =>
  useStaffMutation(({ id, toBranchId }: { id: string; toBranchId: string }) => api.transferStaff(id, toBranchId));
export const useSetStaffActive = () =>
  useStaffMutation(({ id, active }: { id: string; active: boolean }) => api.setStaffActive(id, active));
export const useResetStaffPassword = () =>
  useStaffMutation(({ id, password }: { id: string; password: string }) => api.resetStaffPassword(id, password));
