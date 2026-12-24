'use client';

import { CalendarClockIcon, CheckCircle2Icon, PencilIcon, PhoneIcon, ReceiptTextIcon, UsersIcon, UtensilsIcon, XCircleIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { MoneyText } from '@/components/shared/money-text';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api-client';
import { formatDhakaDateTime } from '@/lib/datetime';
import { formatMoney } from '@/lib/money';
import type { Booking } from '../api';
import { useBookingAction } from '../hooks';
import { formatWindow } from '../time';
import { BookingStatusBadge, FeeChip } from './booking-badges';

/** One booking: details plus the actions its status allows (A-05: seated guests can't be cancelled). */
export function BookingDetailSheet({
  booking,
  archived,
  onClose,
  onEdit,
}: {
  booking: Booking | null;
  archived: boolean;
  onClose: () => void;
  onEdit: (b: Booking) => void;
}) {
  const action = useBookingAction();
  const [cancelling, setCancelling] = useState(false);

  const run = (b: Booking, kind: 'seat' | 'complete') => {
    action.mutate(
      { id: b.id, action: kind },
      {
        onSuccess: () => {
          toast.success(kind === 'seat' ? `${b.customerName} seated at ${b.tableCode}` : `${b.tableCode} is free again`);
          onClose();
        },
        onError: (e) => toast.error(e instanceof ApiError ? e.message : "Couldn't reach the server. Try again."),
      },
    );
  };

  return (
    <>
      <Sheet open={booking !== null && !cancelling} onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="overflow-y-auto sm:max-w-md">
          {booking && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-2">
                  <BookingStatusBadge status={booking.status} />
                  <span className="font-mono text-sm text-ink-muted">Table {booking.tableCode}</span>
                </div>
                <SheetTitle className="text-xl">{booking.customerName}</SheetTitle>
                <SheetDescription className="font-mono tabular-nums">{formatWindow(booking)}</SheetDescription>
              </SheetHeader>

              <dl className="mx-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-[10px] border bg-card p-4 text-sm">
                <dt className="flex items-center gap-1.5 text-ink-muted">
                  <PhoneIcon className="size-4" aria-hidden /> Phone
                </dt>
                <dd>
                  <a href={`tel:${booking.customerPhone.replace(/[^\d+]/g, '')}`} className="font-mono underline-offset-2 hover:underline">
                    {booking.customerPhone}
                  </a>
                </dd>
                <dt className="flex items-center gap-1.5 text-ink-muted">
                  <UsersIcon className="size-4" aria-hidden /> Guests
                </dt>
                <dd className="font-mono">{booking.partySize ?? '—'}</dd>
                <dt className="text-ink-muted">Fee</dt>
                <dd>{booking.fee ? <FeeChip fee={booking.fee} /> : 'None'}</dd>
                {booking.advanceAppliedTo && (
                  <>
                    <dt className="text-ink-muted">Advance used</dt>
                    <dd>
                      <Link href={`/counter/orders/${booking.advanceAppliedTo.orderId}`} className="inline-flex items-center gap-1 font-mono underline-offset-2 hover:underline">
                        <ReceiptTextIcon className="size-4" aria-hidden /> {booking.advanceAppliedTo.receiptNo}
                      </Link>
                    </dd>
                  </>
                )}
                {booking.notes && (
                  <>
                    <dt className="text-ink-muted">Notes</dt>
                    <dd className="break-words">{booking.notes}</dd>
                  </>
                )}
                {booking.cancelReason && (
                  <>
                    <dt className="text-ink-muted">Reason</dt>
                    <dd className="break-words">{booking.cancelReason}</dd>
                  </>
                )}
                <dt className="text-ink-muted">Booked</dt>
                <dd>{formatDhakaDateTime(booking.createdAt)}</dd>
              </dl>

              {booking.status === 'SEATED' && booking.fee?.type === 'ADVANCE' && !booking.fee.returnedAt && !booking.advanceAppliedTo && (
                <p className="mx-4 rounded-[10px] border border-herb/40 bg-herb/12 px-3 py-2 text-sm text-herb">
                  When they pay, choose this booking under “Advance from booking” in New sale: {formatMoney(booking.fee.amount)} comes off the bill.
                </p>
              )}

              <div className="mt-auto flex flex-col gap-2 p-4">
                {booking.status === 'BOOKED' && (
                  <>
                    <Button className="h-12 text-base" disabled={action.isPending} onClick={() => run(booking, 'seat')}>
                      <UtensilsIcon aria-hidden /> Seat guests
                    </Button>
                    <Button variant="outline" className="h-12 text-base" disabled={archived} onClick={() => onEdit(booking)}>
                      <PencilIcon aria-hidden /> Change time, table or details
                    </Button>
                    <Button
                      variant="outline"
                      className="h-12 border-chili/40 text-base text-chili hover:text-chili"
                      onClick={() => setCancelling(true)}
                    >
                      <XCircleIcon aria-hidden /> Cancel booking
                    </Button>
                  </>
                )}
                {booking.status === 'SEATED' && (
                  <Button className="h-12 text-base" disabled={action.isPending} onClick={() => run(booking, 'complete')}>
                    <CheckCircle2Icon aria-hidden /> Guests left · complete
                  </Button>
                )}
                {(booking.status === 'COMPLETED' || booking.status === 'CANCELLED') && (
                  <p className="flex items-center gap-2 text-sm text-ink-muted">
                    <CalendarClockIcon className="size-4" aria-hidden /> This booking is closed.
                  </p>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      <CancelDialog
        booking={cancelling ? booking : null}
        onClose={(done) => {
          setCancelling(false);
          if (done) onClose();
        }}
      />
    </>
  );
}

/** Second step for cancel: reason required (3+ characters); the fee goes back, minus the 20 % kept from an advance (Q-004, Q-006). */
function CancelDialog({ booking, onClose }: { booking: Booking | null; onClose: (done: boolean) => void }) {
  return (
    <Dialog open={booking !== null} onOpenChange={(o) => !o && onClose(false)}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        {booking && <CancelForm key={booking.id} booking={booking} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function CancelForm({ booking, onClose }: { booking: Booking; onClose: (done: boolean) => void }) {
  const action = useBookingAction();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      setError('Give a reason (at least 3 characters).');
      return;
    }
    action.mutate(
      { id: booking.id, action: 'cancel', reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success(`Booking for ${booking.customerName} cancelled`);
          onClose(true);
        },
        onError: (err) => setError(err instanceof ApiError ? err.message : "Couldn't reach the server. Try again."),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogHeader>
        <DialogTitle>Cancel this booking?</DialogTitle>
        <DialogDescription>
          Table {booking.tableCode} becomes free for {formatWindow(booking)}.
        </DialogDescription>
      </DialogHeader>
      {booking.fee && (
        <p className="mt-4 rounded-[10px] border bg-surface-sunken px-3 py-2 text-sm">
          Hand back <MoneyText minor={booking.fee.refund.returned} className="font-semibold" /> to the guest.{' '}
          {booking.fee.refund.kept > 0 ? (
            <>
              The restaurant keeps <MoneyText minor={booking.fee.refund.kept} /> (20%) of the <MoneyText minor={booking.fee.amount} /> advance.
            </>
          ) : (
            `This is the full ${booking.fee.type === 'ADVANCE' ? 'advance' : 'charge'}.`
          )}
        </p>
      )}
      <div className="my-4 space-y-1.5">
        <Label htmlFor="cancel-reason">Reason</Label>
        <Textarea
          id="cancel-reason"
          rows={3}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setError(null);
          }}
          aria-invalid={!!error}
          aria-describedby={error ? 'cancel-reason-error' : undefined}
        />
        {error && (
          <p id="cancel-reason-error" role="alert" className="text-xs text-chili">
            {error}
          </p>
        )}
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={() => onClose(false)}>
          Keep booking
        </Button>
        <Button type="submit" className="bg-chili text-white hover:bg-chili/90" disabled={action.isPending}>
          {action.isPending ? 'Cancelling…' : 'Cancel booking'}
        </Button>
      </DialogFooter>
    </form>
  );
}
