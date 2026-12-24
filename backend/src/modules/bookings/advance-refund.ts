import type { Booking } from '@prisma/client';

/** Q-006: the restaurant keeps this share of a booking ADVANCE when the guest takes it back. */
export const ADVANCE_KEPT_PERCENT = 20;

export type FeeRefund = {
  /** Poisha handed back to the guest. */
  returned: number;
  /** Poisha the restaurant keeps; counts as collected booking-fee income in finance. */
  kept: number;
};

type FeeFields = Pick<Booking, 'feeType' | 'feeAmount' | 'feeReturnedAt' | 'feeReturnedAmount'>;

/**
 * What the guest gets when a fee is given back: an ADVANCE minus 20 % (rounded half up, in
 * poisha), a CHARGE in full (Q-004). `returned + kept` is always exactly the fee.
 */
export function splitFeeRefund(type: 'ADVANCE' | 'CHARGE', amount: number): FeeRefund {
  const kept = type === 'ADVANCE' ? Math.floor((amount * ADVANCE_KEPT_PERCENT + 50) / 100) : 0;
  return { returned: amount - kept, kept };
}

/** The recorded split of a returned fee, or the split that would apply if it were returned now. */
export function feeRefundOf(b: FeeFields): FeeRefund | null {
  if (!b.feeType || !b.feeAmount) return null;
  if (!b.feeReturnedAt) return splitFeeRefund(b.feeType, b.feeAmount);
  // Fees returned before Q-006 have no recorded amount: those went back in full.
  const returned = b.feeReturnedAmount ?? b.feeAmount;
  return { returned, kept: b.feeAmount - returned };
}
