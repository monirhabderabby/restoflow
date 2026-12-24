'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangleIcon } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/shared/form-field';
import { SegmentedControl } from '@/components/shared/segmented-control';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import type { DiningTable } from '@/features/tables/api';
import { ApiError } from '@/lib/api-client';
import { toTakaInput } from '@/lib/money';
import type { Booking } from '../api';
import { useCreateBooking, useUpdateBooking } from '../hooks';
import { bookingFormSchema, emptyBookingForm, toCreateBody, toUpdateBody, type BookingFormValues, type FeeChoice } from '../schemas';
import { businessDate, dhakaParts } from '../time';
import { FeeChip } from './booking-badges';

export type BookingDraft = { date: string; tableId?: string; start?: string };

const FEE_OPTIONS: readonly { value: FeeChoice; label: string }[] = [
  { value: 'NONE', label: 'No fee' },
  { value: 'ADVANCE', label: 'Advance' },
  { value: 'CHARGE', label: 'Charge' },
];

/** API detail paths → form fields, so 409/422 messages show next to the right input. */
const FIELD_OF: Record<string, keyof BookingFormValues> = {
  tableId: 'tableId',
  startAt: 'start',
  endAt: 'end',
  customerName: 'customerName',
  customerPhone: 'customerPhone',
  partySize: 'partySize',
  'fee.amount': 'feeAmount',
  fee: 'feeAmount',
  notes: 'notes',
};

function editValues(b: Booking, cutoffHour: number): BookingFormValues {
  return {
    tableId: b.tableId,
    date: businessDate(new Date(b.startAt), cutoffHour),
    start: dhakaParts(b.startAt).time,
    end: dhakaParts(b.endAt).time,
    customerName: b.customerName,
    customerPhone: b.customerPhone,
    partySize: b.partySize ? String(b.partySize) : '',
    feeType: b.fee?.type ?? 'NONE',
    feeAmount: b.fee ? toTakaInput(b.fee.amount) : '',
    notes: b.notes ?? '',
  };
}

/** New booking (booking = null, optionally prefilled from a tapped slot) or reschedule/edit. */
export function BookingFormSheet({
  open,
  onOpenChange,
  branchId,
  cutoffHour,
  tables,
  booking,
  draft,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchId: string;
  cutoffHour: number;
  tables: DiningTable[];
  booking: Booking | null;
  draft: BookingDraft;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="text-xl">{booking ? `Change booking · ${booking.customerName}` : 'New booking'}</SheetTitle>
          <SheetDescription>Times are Dhaka time. A table can’t hold two bookings at once.</SheetDescription>
        </SheetHeader>
        <BookingForm
          key={booking?.id ?? `new-${draft.date}-${draft.tableId ?? ''}-${draft.start ?? ''}`}
          branchId={branchId}
          cutoffHour={cutoffHour}
          tables={tables}
          booking={booking}
          draft={draft}
          onDone={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  );
}

function BookingForm({
  branchId,
  cutoffHour,
  tables,
  booking,
  draft,
  onDone,
}: {
  branchId: string;
  cutoffHour: number;
  tables: DiningTable[];
  booking: Booking | null;
  draft: BookingDraft;
  onDone: () => void;
}) {
  const create = useCreateBooking();
  const update = useUpdateBooking();
  // Switched-off tables can't take bookings; the booking's own table stays listed so the form reads right.
  const choices = tables.filter((t) => t.isActive || t.id === booking?.tableId);
  const items = choices.map((t) => ({ value: t.id, label: `${t.code} · ${t.capacity} seats` }));
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BookingFormValues>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues: booking
      ? editValues(booking, cutoffHour)
      : emptyBookingForm(draft.date, draft.tableId ?? (choices.length === 1 ? (choices[0]?.id ?? '') : ''), draft.start ?? ''),
  });
  const feeType = useWatch({ control, name: 'feeType' });

  const onSubmit = handleSubmit(async (v) => {
    try {
      if (booking) {
        await update.mutateAsync({ id: booking.id, body: toUpdateBody(v, cutoffHour) });
        toast.success('Booking updated');
      } else {
        await create.mutateAsync({ branchId, body: toCreateBody(v, cutoffHour) });
        toast.success(`Booked ${v.customerName.trim()}`);
      }
      onDone();
    } catch (e) {
      if (!(e instanceof ApiError)) {
        toast.error("Couldn't reach the server. Check the connection and save again.");
        return;
      }
      if (e.code === 'BOOKING_CONFLICT') {
        // e.g. "Table T4 is booked 22 Dec, 7:00 pm – 8:30 pm": shown inline under the start time.
        setError('start', { message: e.message }, { shouldFocus: true });
        return;
      }
      const mapped = (e.details ?? []).filter((d) => FIELD_OF[d.path]);
      mapped.forEach((d) => {
        const field = FIELD_OF[d.path];
        if (field) setError(field, { message: d.message });
      });
      if (mapped.length === 0) toast.error(e.message);
    }
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4 px-4" noValidate>
      <FormField id="tableId" label="Table" error={errors.tableId?.message}>
        <Controller
          control={control}
          name="tableId"
          render={({ field }) => (
            <Select items={items} value={field.value || null} onValueChange={(v) => typeof v === 'string' && field.onChange(v)}>
              <SelectTrigger id="tableId" className="h-12 w-full text-base" aria-invalid={!!errors.tableId}>
                <SelectValue placeholder="Choose a table" />
              </SelectTrigger>
              <SelectContent>
                {items.map((i) => (
                  <SelectItem key={i.value} value={i.value}>
                    {i.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormField>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <FormField id="date" label="Day" error={errors.date?.message} help="Times after midnight count for this day.">
            <Input id="date" type="date" className="h-12 font-mono" {...register('date')} aria-invalid={!!errors.date} />
          </FormField>
        </div>
        <FormField id="start" label="Start" error={errors.start?.message}>
          <Input id="start" type="time" step={900} className="h-12 font-mono" {...register('start')} aria-invalid={!!errors.start} />
        </FormField>
        <FormField id="end" label="End" optional error={errors.end?.message} help="Empty = 90 minutes">
          <Input id="end" type="time" step={900} className="h-12 font-mono" {...register('end')} aria-invalid={!!errors.end} />
        </FormField>
      </div>
      {errors.start?.message?.startsWith('Table ') && (
        <p className="-mt-2 flex items-start gap-2 text-sm text-chili">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden /> Pick another time or another table.
        </p>
      )}

      <FormField id="customerName" label="Guest name" error={errors.customerName?.message}>
        <Input id="customerName" autoComplete="off" className="h-12 text-base" {...register('customerName')} aria-invalid={!!errors.customerName} />
      </FormField>
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <FormField id="customerPhone" label="Phone" error={errors.customerPhone?.message}>
          <Input
            id="customerPhone"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            className="h-12 text-base"
            {...register('customerPhone')}
            aria-invalid={!!errors.customerPhone}
          />
        </FormField>
        <FormField id="partySize" label="Guests" optional error={errors.partySize?.message}>
          <Input
            id="partySize"
            inputMode="numeric"
            className="h-12 font-mono tabular-nums"
            {...register('partySize')}
            aria-invalid={!!errors.partySize}
          />
        </FormField>
      </div>

      {booking ? (
        booking.fee && (
          <div className="rounded-[10px] border bg-surface-sunken px-4 py-3 text-sm">
            <FeeChip fee={booking.fee} /> <span className="text-ink-muted">Fees can’t be changed after booking.</span>
          </div>
        )
      ) : (
        <fieldset className="space-y-2 rounded-[10px] border p-3">
          <legend className="px-1 text-sm font-medium">Booking fee</legend>
          <Controller
            control={control}
            name="feeType"
            render={({ field }) => <SegmentedControl label="Booking fee" options={FEE_OPTIONS} value={field.value} onChange={field.onChange} />}
          />
          {feeType !== 'NONE' && (
            <FormField
              id="feeAmount"
              label="Amount in taka"
              error={errors.feeAmount?.message}
              help={
                feeType === 'ADVANCE'
                  ? 'Taken now and taken off the bill when the guests pay. If they want it back, the restaurant keeps 20%.'
                  : 'Taken now and kept; it does not reduce the bill.'
              }
            >
              <Input
                id="feeAmount"
                inputMode="decimal"
                placeholder="0.00"
                className="h-12 font-mono text-lg tabular-nums"
                {...register('feeAmount')}
                aria-invalid={!!errors.feeAmount}
              />
            </FormField>
          )}
        </fieldset>
      )}

      <FormField id="notes" label="Notes" optional error={errors.notes?.message}>
        <Textarea id="notes" rows={2} {...register('notes')} />
      </FormField>

      <SheetFooter className="mt-auto px-0">
        <Button type="submit" className="h-12 w-full text-base" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : booking ? 'Save changes' : 'Save booking'}
        </Button>
      </SheetFooter>
    </form>
  );
}
