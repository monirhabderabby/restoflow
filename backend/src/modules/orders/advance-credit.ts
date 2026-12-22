import { notFound } from '../../lib/errors.js';

export type AdvanceCreditInput = {
  tenantId: string;
  branchId: string;
  bookingId: string;
  total: number;
};

/**
 * Q-001: an ADVANCE booking fee is credited against the bill (payments + advanceCredit = total).
 * Bookings arrive in T09; until then no booking can exist, so any bookingId is unknown (404).
 * T09 replaces this body: same branch, status BOOKED/SEATED, feeType ADVANCE, fee not returned,
 * credit = min(feeAmount, total).
 */
export async function resolveAdvanceCredit(input: AdvanceCreditInput): Promise<number> {
  void input;
  throw notFound('Booking not found');
}
