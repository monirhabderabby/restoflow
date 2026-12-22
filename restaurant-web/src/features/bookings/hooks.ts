'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from './api';

const KEY = ['bookings'] as const;

export const useBookings = (branchId: string | null, date: string | null) =>
  useQuery({
    queryKey: [...KEY, branchId, date],
    queryFn: () => api.listBookings(branchId ?? '', date ?? ''),
    enabled: branchId !== null && date !== null,
    placeholderData: keepPreviousData,
  });

function useBookingMutation<TVars>(fn: (vars: TVars) => Promise<api.Booking>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
}

export const useCreateBooking = () =>
  useBookingMutation(({ branchId, body }: { branchId: string; body: api.CreateBookingBody }) =>
    api.createBooking(branchId, body),
  );
export const useUpdateBooking = () =>
  useBookingMutation(({ id, body }: { id: string; body: api.UpdateBookingBody }) => api.updateBooking(id, body));
/** Seat / complete / cancel: never optimistic, the list refetches afterwards. */
export const useBookingAction = () =>
  useBookingMutation(({ id, action, reason }: { id: string; action: api.BookingAction; reason?: string }) =>
    api.bookingAction(id, action, reason),
  );
