'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from './api';

const KEY = ['orders'] as const;

export const useOrderSearch = (search: api.OrderSearch) =>
  useQuery({ queryKey: [...KEY, 'search', search], queryFn: () => api.searchOrders(search), placeholderData: keepPreviousData });

export const useOrder = (id: string) => useQuery({ queryKey: [...KEY, 'one', id], queryFn: () => api.getOrder(id) });

export function useCheckout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ branchId, body, key }: { branchId: string; body: api.CheckoutBody; key: string }) =>
      api.checkout(branchId, body, key),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: KEY });
      // A used booking advance leaves the "Advance from booking" list.
      void qc.invalidateQueries({ queryKey: ['bookings'] });
    },
  });
}

/** Void: never optimistic (design.md §5); the list and receipt refetch afterwards. */
export function useVoidOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.voidOrder(id, reason),
    onSuccess: () => {
      // Voiding a sale frees its booking advance and changes the finance figures.
      void qc.invalidateQueries({ queryKey: ['bookings'] });
      void qc.invalidateQueries({ queryKey: ['finance'] });
      return qc.invalidateQueries({ queryKey: KEY });
    },
  });
}
