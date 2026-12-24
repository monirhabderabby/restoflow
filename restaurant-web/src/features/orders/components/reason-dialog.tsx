'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { MoneyText } from '@/components/shared/money-text';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api-client';
import { formatMoney, sumMinor } from '@/lib/money';
import type { Order } from '../api';
import { useOrderAction } from '../hooks';

export type OrderAction = 'void' | 'refund';

const COPY = {
  void: {
    title: 'Void this sale?',
    body: 'Use void for a sale that should never have happened (wrong items, test sale). The order stays listed with a VOID stamp and leaves paid sales.',
    confirm: 'Void sale',
    done: 'voided',
  },
  refund: {
    title: 'Refund this sale?',
    body: 'Use refund when the guest gets their money back. The order stays listed with a REFUNDED stamp and leaves paid sales. Hand the money back yourself: Restoflow does not move money.',
    confirm: 'Refund sale',
    done: 'refunded',
  },
} as const;

/** Second step for void/refund; a reason of 3+ characters is required (server rule). */
export function ReasonDialog({ order, action, onClose }: { order: Order | null; action: OrderAction; onClose: () => void }) {
  return (
    <Dialog open={order !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        {order && <ReasonForm key={`${order.id}-${action}`} order={order} action={action} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function ReasonForm({ order, action, onClose }: { order: Order; action: OrderAction; onClose: () => void }) {
  const mutation = useOrderAction();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const copy = COPY[action];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      setError('Give a reason (at least 3 characters).');
      return;
    }
    setError(null);
    mutation.mutate(
      { id: order.id, action, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success(`${order.receiptNo} ${copy.done}`);
          onClose();
        },
        onError: (err) => setError(err instanceof ApiError ? err.message : 'Could not reach the server. Try again.'),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogHeader>
        <DialogTitle className="text-lg">{copy.title}</DialogTitle>
        <DialogDescription>
          <span className="font-mono tabular-nums">
            {order.receiptNo} · {formatMoney(order.total)}
          </span>
          . {copy.body}
        </DialogDescription>
      </DialogHeader>
      {order.advanceRefund && <AdvanceNote order={order} split={order.advanceRefund} action={action} />}
      <div className="my-4 space-y-1.5">
        <Label htmlFor="reason">Reason</Label>
        <Textarea
          id="reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={300}
          rows={3}
          aria-invalid={error !== null}
          aria-describedby={error ? 'reason-error' : undefined}
          autoFocus
        />
        {error && (
          <p id="reason-error" role="alert" className="text-xs text-chili">
            {error}
          </p>
        )}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" className="min-h-12" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" className="min-h-12 bg-chili text-white hover:bg-chili/90" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : copy.confirm}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** The sale used a booking advance: a refund pays out 80 % of it (Q-006), a void frees it. */
function AdvanceNote({ order, split, action }: { order: Order; split: NonNullable<Order['advanceRefund']>; action: OrderAction }) {
  const paid = sumMinor(order.payments.map((p) => p.amount));
  return (
    <p className="mt-4 rounded-[10px] border bg-surface-sunken px-3 py-2 text-sm">
      {action === 'void' ? (
        'The booking advance on this sale is freed, so you can use it on the correct sale.'
      ) : (
        <>
          Hand back <MoneyText minor={sumMinor([paid, split.returned])} className="font-semibold" />: <MoneyText minor={paid} /> paid at the till
          plus <MoneyText minor={split.returned} /> of the booking advance. The restaurant keeps <MoneyText minor={split.kept} /> (20%), and the
          advance can&apos;t be used again.
        </>
      )}
    </p>
  );
}
