import type { Prisma } from '@prisma/client';
import { AppError, notFound } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';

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
 * it again (that sale never happened).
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
 * collide (Mongo write conflict → the loser retries), then re-check that no order took it.
 */
export async function claimAdvance(tx: Prisma.TransactionClient, bookingId: string): Promise<void> {
  await tx.booking.update({ where: { id: bookingId }, data: { updatedAt: new Date() } });
  const used = await tx.order.findFirst({
    where: { bookingId, status: { not: 'VOIDED' } },
    select: { receiptNo: true },
  });
  if (used) throw alreadyUsed(used.receiptNo);
}
