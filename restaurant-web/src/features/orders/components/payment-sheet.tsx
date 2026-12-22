'use client';

import { AlertTriangleIcon, CheckCircle2Icon } from 'lucide-react';
import { useState } from 'react';
import { MoneyText } from '@/components/shared/money-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import { PAYMENT_METHODS, type OrderPayment } from '../api';
import { EMPTY_DRAFT, METHOD_LABELS, fillRemaining, summarise, type PaymentDraft } from '../payments';
import { PaymentChip } from './order-badges';

/**
 * Split payment entry. Confirm stays disabled until the rows add up to the total exactly
 * (mirrors the server's PAYMENT_MISMATCH rule; the server stays the authority).
 */
export function PaymentSheet({
  open,
  onOpenChange,
  total,
  credit = 0,
  pending,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  total: number;
  /** Booking advance taken off the bill (Q-001); payments cover total − credit. */
  credit?: number;
  pending: boolean;
  error: string | null;
  onConfirm: (payments: OrderPayment[]) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="text-xl">Take payment</SheetTitle>
          <SheetDescription>
            {credit > 0 ? (
              <>
                Bill <MoneyText minor={total} className="text-foreground" /> − advance <MoneyText minor={credit} className="text-foreground" /> ={' '}
                <MoneyText minor={total - credit} className="font-semibold text-foreground" /> to pay.
              </>
            ) : (
              <>
                Total <MoneyText minor={total} className="font-semibold text-foreground" />. Split across methods if needed.
              </>
            )}
          </SheetDescription>
        </SheetHeader>
        {/* Keyed by the amount due so a changed cart always starts from empty rows. */}
        <PaymentForm key={`${total}-${credit}`} total={total - credit} pending={pending} error={error} onConfirm={onConfirm} />
      </SheetContent>
    </Sheet>
  );
}

function PaymentForm({
  total,
  pending,
  error,
  onConfirm,
}: {
  total: number;
  pending: boolean;
  error: string | null;
  onConfirm: (payments: OrderPayment[]) => void;
}) {
  const [draft, setDraft] = useState<PaymentDraft>(EMPTY_DRAFT);
  const summary = summarise(total, draft);
  const settled = summary.remaining === 0;

  return (
    <form
      className="flex flex-1 flex-col gap-3 px-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (summary.canConfirm && !pending) onConfirm(summary.payments);
      }}
    >
      {total === 0 && (
        <p className="flex items-center gap-2 rounded-[10px] border border-herb/40 bg-herb/12 px-4 py-3 text-sm font-medium text-herb">
          <CheckCircle2Icon className="size-4" aria-hidden /> The booking advance covers the whole bill. Nothing to collect.
        </p>
      )}
      {total > 0 && PAYMENT_METHODS.map((method) => {
        const invalid = summary.invalid.includes(method);
        const id = `pay-${method}`;
        return (
          <div key={method} className="rounded-[10px] border bg-card p-3">
            <div className="mb-2 flex items-center justify-between">
              <Label htmlFor={id}>
                <PaymentChip method={method} />
                <span className="sr-only"> amount in taka</span>
              </Label>
              <Button
                type="button"
                variant="ghost"
                className="min-h-12 px-3"
                onClick={() => setDraft((d) => fillRemaining(total, d, method))}
                aria-label={`Fill remaining with ${METHOD_LABELS[method]}`}
                disabled={pending}
              >
                Fill remaining
              </Button>
            </div>
            <Input
              id={id}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              className="h-12 font-mono text-lg tabular-nums"
              value={draft[method]}
              onChange={(e) => setDraft((d) => ({ ...d, [method]: e.target.value }))}
              aria-invalid={invalid}
              aria-describedby={invalid ? `${id}-err` : undefined}
              disabled={pending}
            />
            {invalid && (
              <p id={`${id}-err`} role="alert" className="mt-1 text-xs text-chili">
                Enter taka with up to 2 decimals, e.g. 250.50
              </p>
            )}
          </div>
        );
      })}

      <div
        aria-live="polite"
        className={cn(
          'flex items-center justify-between rounded-[10px] border px-4 py-3 text-base font-medium',
          settled ? 'border-herb/40 bg-herb/12 text-herb' : 'bg-surface-sunken',
        )}
      >
        <span className="flex items-center gap-2">
          {settled ? <CheckCircle2Icon className="size-4" aria-hidden /> : null}
          {summary.remaining < 0 ? 'Over by' : 'Remaining'}
        </span>
        <span className="font-mono text-xl tabular-nums" data-testid="remaining">
          {formatMoney(Math.abs(summary.remaining))}
        </span>
      </div>

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-[10px] border border-chili/40 bg-chili/12 px-3 py-2 text-sm text-chili">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}

      <SheetFooter className="mt-auto px-0">
        <Button
          type="submit"
          className="h-14 w-full bg-saffron text-lg font-semibold text-foreground hover:bg-saffron/90"
          disabled={!summary.canConfirm || pending}
        >
          {pending ? 'Saving sale…' : `Confirm ${formatMoney(total)}`}
        </Button>
      </SheetFooter>
    </form>
  );
}
