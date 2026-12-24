import type { Order, Prisma } from '@prisma/client';
import { AppError, notFound } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { feeRefundOf, splitFeeRefund, type FeeRefund } from '../bookings/advance-refund.js';

export type AdvanceCreditInput = {
  branchId: string;
  bookingId: string;
  total: number;
};

const invalidBooking = (message: string): AppError =>
  new AppError(422, 'VALIDATION_ERROR', message, [{ path: 'bookingId', message }]);

const alreadyUsed = (receiptNo: string): AppError =>
  new AppError(409, 'CONFLICT', `This advance was already used on ${receiptNo}`, [
    { path: 'bookingId', message: `This advance was already used on ${receiptNo}` },
  ]);

const alreadyReturned = (): AppError =>
  invalidBooking('This advance was already given back to the guest');

/**
 * Q-001: an ADVANCE booking fee is credited against the bill (payments + advanceCredit = total).
 * Rules: the booking belongs to this branch (otherwise 404), the guests are SEATED (a seated
 * booking can no longer be cancelled, so its fee can never also be returned, A-05/Q-004), the fee
 * is an ADVANCE that was not given back, and no other order has used it. Only a voided order frees
 * it again (that sale never happened); a refund pays it out, so it is used up (Q-006).
 * Credit = min(advance, total); any excess is not change owed by the system.
 */
export async function resolveAdvanceCredit(input: AdvanceCreditInput): Promise<number> {
  const booking = await prisma.booking.findUnique({ where: { id: input.bookingId } });
  if (!booking || booking.branchId !== input.branchId) throw notFound('Booking not found');
  if (booking.status !== 'SEATED') {
    throw invalidBooking('Seat the guests before using their advance');
  }
  if (booking.feeReturnedAt) throw alreadyReturned();
  if (booking.feeType !== 'ADVANCE' || !booking.feeAmount) {
    throw invalidBooking('This booking has no advance to credit');
  }
  const used = await prisma.order.findFirst({
    where: { bookingId: booking.id, status: { not: 'VOIDED' } },
    select: { receiptNo: true },
  });
  if (used) throw alreadyUsed(used.receiptNo);
  return Math.min(booking.feeAmount, input.total);
}

/**
 * Inside the checkout transaction: touch the booking so two checkouts using the same advance
 * collide (Mongo write conflict → the loser retries), then re-check that no order took it and
 * that it was not refunded in the meantime.
 */
export async function claimAdvance(tx: Prisma.TransactionClient, bookingId: string): Promise<void> {
  const booking = await tx.booking.update({
    where: { id: bookingId },
    data: { updatedAt: new Date() },
  });
  if (booking.feeReturnedAt) throw alreadyReturned();
  const used = await tx.order.findFirst({
    where: { bookingId, status: { not: 'VOIDED' } },
    select: { receiptNo: true },
  });
  if (used) throw alreadyUsed(used.receiptNo);
}

/**
 * Q-006: refunding an order that used an advance gives the guest 80 % of the whole advance back
 * and keeps 20 %. Runs in the refund's transaction so the order and the booking always agree.
 */
export async function returnAdvance(
  tx: Prisma.TransactionClient,
  bookingId: string,
  at: Date,
): Promise<void> {
  const booking = await tx.booking.findUnique({ where: { id: bookingId } });
  if (!booking || booking.feeType !== 'ADVANCE' || !booking.feeAmount || booking.feeReturnedAt) {
    return;
  }
  await tx.booking.update({
    where: { id: bookingId },
    data: {
      feeReturnedAt: at,
      feeReturnedAmount: splitFeeRefund('ADVANCE', booking.feeAmount).returned,
    },
  });
}

type OrderAdvanceFields = Pick<Order, 'bookingId' | 'status'>;

/** Advance split per booking id, for the orders that used one (see `OrderDto.advanceRefund`). */
export async function advanceRefunds(
  orders: readonly OrderAdvanceFields[],
): Promise<(order: OrderAdvanceFields) => FeeRefund | null> {
  const ids = orders.flatMap((o) => (o.bookingId && o.status !== 'VOIDED' ? [o.bookingId] : []));
  if (ids.length === 0) return () => null;
  const bookings = await prisma.booking.findMany({ where: { id: { in: ids } } });
  const byId = new Map(bookings.map((b) => [b.id, b]));
  return (order) => {
    const booking = order.bookingId ? byId.get(order.bookingId) : undefined;
    if (!booking || order.status === 'VOIDED') return null;
    // Orders refunded before Q-006 never paid the advance out.
    if (order.status === 'REFUNDED' && !booking.feeReturnedAt) return null;
    return feeRefundOf(booking);
  };
}
