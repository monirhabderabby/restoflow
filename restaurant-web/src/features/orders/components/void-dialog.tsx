'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api-client';
import { formatMoney } from '@/lib/money';
import type { Order } from '../api';
import { useVoidOrder } from '../hooks';

/** Second step for void; a reason of 3+ characters is required (server rule). */
export function VoidDialog({ order, onClose }: { order: Order | null; onClose: () => void }) {
  return (
    <Dialog open={order !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        {order && <VoidForm key={order.id} order={order} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function VoidForm({ order, onClose }: { order: Order; onClose: () => void }) {
  const mutation = useVoidOrder();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      setError('Give a reason (at least 3 characters).');
      return;
    }
    setError(null);
    mutation.mutate(
      { id: order.id, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success(`${order.receiptNo} voided`);
          onClose();
        },
        onError: (err) => setError(err instanceof ApiError ? err.message : 'Could not reach the server. Try again.'),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogHeader>
        <DialogTitle className="text-lg">Void this sale?</DialogTitle>
        <DialogDescription>
          <span className="font-mono tabular-nums">
            {order.receiptNo} · {formatMoney(order.total)}
          </span>
          . Use void for a sale that should never have happened (wrong items, test sale). The order stays listed with a VOID stamp and leaves paid sales.
        </DialogDescription>
      </DialogHeader>
      {order.advanceCredit > 0 && (
        <p className="mt-4 rounded-[10px] border bg-surface-sunken px-3 py-2 text-sm">
          The booking advance on this sale is freed, so you can use it on the correct sale.
        </p>
      )}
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
          {mutation.isPending ? 'Saving…' : 'Void sale'}
        </Button>
      </DialogFooter>
    </form>
  );
}
