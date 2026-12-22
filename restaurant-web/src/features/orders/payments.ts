import { parseTaka, toTakaInput } from '@/lib/money';
import type { OrderPayment, PaymentMethod } from './api';

/** One row per method in the payment sheet; amounts stay text (taka) until sent. */
export type PaymentDraft = Record<PaymentMethod, string>;
export const EMPTY_DRAFT: PaymentDraft = { CASH: '', BKASH: '', NAGAD: '', CARD: '' };
export const METHOD_LABELS: Record<PaymentMethod, string> = { CASH: 'Cash', BKASH: 'bKash', NAGAD: 'Nagad', CARD: 'Card' };

export type DraftSummary = {
  /** poisha entered so far (valid rows only) */
  paid: number;
  /** total − paid; negative means over-payment */
  remaining: number;
  /** rows whose text is not a valid taka amount */
  invalid: PaymentMethod[];
  payments: OrderPayment[];
  canConfirm: boolean;
};

/**
 * `total` is the amount due (bill minus any booking advance). Due 0 (an advance covers the
 * whole bill) confirms with no payment rows; otherwise at least one row must cover it exactly.
 */
export function summarise(total: number, draft: PaymentDraft): DraftSummary {
  const payments: OrderPayment[] = [];
  const invalid: PaymentMethod[] = [];
  for (const method of Object.keys(draft) as PaymentMethod[]) {
    const text = draft[method].trim();
    if (text === '') continue;
    const minor = parseTaka(text);
    if (minor === null) invalid.push(method);
    else if (minor > 0) payments.push({ method, amount: minor });
  }
  const paid = payments.reduce((n, p) => n + p.amount, 0);
  const remaining = total - paid;
  return { paid, remaining, invalid, payments, canConfirm: total >= 0 && remaining === 0 && invalid.length === 0 && (total === 0 || payments.length > 0) };
}

/** "Fill remaining" on one row: that row takes whatever is still unpaid (other rows unchanged). */
export function fillRemaining(total: number, draft: PaymentDraft, method: PaymentMethod): PaymentDraft {
  const others = summarise(total, { ...draft, [method]: '' });
  return { ...draft, [method]: others.remaining > 0 ? toTakaInput(others.remaining) : '' };
}
