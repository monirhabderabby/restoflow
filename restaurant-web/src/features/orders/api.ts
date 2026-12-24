import type { FeeRefund } from '@/features/bookings/api';
import { api, apiPage, type Page } from '@/lib/api-client';

export type OrderStatus = 'PAID' | 'VOIDED' | 'REFUNDED';
export const PAYMENT_METHODS = ['CASH', 'BKASH', 'NAGAD', 'CARD'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type OrderItem = { menuItemId: string; name: string; unitPrice: number; quantity: number; lineTotal: number };
export type OrderPayment = { method: PaymentMethod; amount: number };

export type Order = {
  id: string;
  branchId: string;
  receiptNo: string;
  receiptSeq: number;
  status: OrderStatus;
  customerPhone: string | null;
  items: OrderItem[];
  payments: OrderPayment[];
  subtotal: number;
  total: number;
  advanceCredit: number;
  bookingId: string | null;
  /** Set when a booking advance was used: its split if refunded now, or as refunded (Q-006). */
  advanceRefund: FeeRefund | null;
  createdById: string;
  createdByName: string;
  statusReason: string | null;
  statusChangedAt: string | null;
  statusChangedById: string | null;
  createdAt: string;
};

export type OrderDetail = Order & { branch: { id: string; name: string; address: string; phone: string | null } };

export type CheckoutBody = {
  items: { menuItemId: string; quantity: number }[];
  payments: OrderPayment[];
  customerPhone?: string;
  /** A SEATED booking whose ADVANCE comes off the bill (Q-001). */
  bookingId?: string;
};

export type OrderSearch = {
  branchId?: string;
  status?: OrderStatus;
  q?: string;
  page: number;
  pageSize: number;
};

/** The key makes retries safe: the server returns the order it already created for it. */
export const checkout = (branchId: string, body: CheckoutBody, idempotencyKey: string) =>
  api<Order>(`/branches/${branchId}/orders`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Idempotency-Key': idempotencyKey },
  });

/** POST so phone numbers stay out of URLs (and server logs). */
export const searchOrders = (body: OrderSearch): Promise<Page<Order[]>> =>
  apiPage<Order[]>('/orders/search', { method: 'POST', body: JSON.stringify(body) });

export const getOrder = (id: string) => api<OrderDetail>(`/orders/${id}`);
export const voidOrder = (id: string, reason: string) =>
  api<Order>(`/orders/${id}/void`, { method: 'POST', body: JSON.stringify({ reason }) });
export const refundOrder = (id: string, reason: string) =>
  api<Order>(`/orders/${id}/refund`, { method: 'POST', body: JSON.stringify({ reason }) });
