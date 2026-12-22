'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from './api';

const KEY = ['menu'] as const;
const ITEMS = [...KEY, 'items'] as const;

export const useMenuItems = () => useQuery({ queryKey: ITEMS, queryFn: api.listMenuItems });
export const useMenuCategories = () => useQuery({ queryKey: [...KEY, 'categories'], queryFn: api.listCategories });

function useInvalidatingMutation<TVars>(fn: (vars: TVars) => Promise<api.MenuItem>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
}

export const useCreateMenuItem = () => useInvalidatingMutation(api.createMenuItem);
export const useUpdateMenuItem = () =>
  useInvalidatingMutation(({ id, body }: { id: string; body: api.UpdateMenuItemBody }) => api.updateMenuItem(id, body));

/** Optimistic on/off (design.md: toggles are the one optimistic write); rolls back if the server refuses. */
export function useSetMenuItemActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api.updateMenuItem(id, { isActive }),
    onMutate: async ({ id, isActive }) => {
      await qc.cancelQueries({ queryKey: ITEMS });
      const previous = qc.getQueryData<api.MenuItem[]>(ITEMS);
      qc.setQueryData<api.MenuItem[]>(ITEMS, (items) => items?.map((m) => (m.id === id ? { ...m, isActive } : m)));
      return { previous };
    },
    onError: (_e, _vars, context) => {
      if (context?.previous) qc.setQueryData(ITEMS, context.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
