import { api } from '@/lib/api-client';

/** What goes back to the guest and what the restaurant keeps (Q-006), in poisha; from the server. */
export type FeeRefund = { returned: number; kept: number };

export type BookingStatus = 'BOOKED' | 'SEATED' | 'COMPLETED' | 'CANCELLED';
export type BookingFeeType = 'ADVANCE' | 'CHARGE';

export type Booking = {
  id: string;
  branchId: string;
  tableId: string;
  tableCode: string;
  customerName: string;
  customerPhone: string;
  partySize: number | null;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  fee: { type: BookingFeeType; amount: number; collectedAt: string | null; returnedAt: string | null; refund: FeeRefund } | null;
  notes: string | null;
  createdById: string;
  seatedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  /** The paid order that used this booking's advance (Q-001). */
  advanceAppliedTo: { orderId: string; receiptNo: string } | null;
  createdAt: string;
};

export type CreateBookingBody = {
  tableId: string;
  customerName: string;
  customerPhone: string;
  partySize?: number;
  startAt: string;
  endAt?: string;
  fee?: { type: BookingFeeType; amount: number };
  notes?: string;
};

/** The fee is never edited after creation. */
export type UpdateBookingBody = Partial<Omit<CreateBookingBody, 'fee' | 'partySize' | 'notes'>> & {
  partySize?: number | null;
  notes?: string | null;
};

export type BookingAction = 'seat' | 'complete' | 'cancel';

/** Bookings overlapping one business day (no phone numbers in the URL: filters are date/status/table). */
export const listBookings = (branchId: string, date: string) =>
  api<Booking[]>(`/branches/${branchId}/bookings?date=${encodeURIComponent(date)}`);
export const createBooking = (branchId: string, body: CreateBookingBody) =>
  api<Booking>(`/branches/${branchId}/bookings`, { method: 'POST', body: JSON.stringify(body) });
export const updateBooking = (id: string, body: UpdateBookingBody) =>
  api<Booking>(`/bookings/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
export const bookingAction = (id: string, action: BookingAction, reason?: string) =>
  api<Booking>(`/bookings/${id}/${action}`, {
    method: 'POST',
    body: JSON.stringify(action === 'cancel' ? { reason } : {}),
  });
