'use client';

import { ArchiveIcon, CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon, TableIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorCard } from '@/components/shared/error-card';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useMe } from '@/features/auth/hooks';
import { useBranch } from '@/features/branches/hooks';
import { useTenantSettings } from '@/features/settings/hooks';
import { useTables } from '@/features/tables/hooks';
import type { Booking } from '../api';
import { useBookings } from '../hooks';
import { addDays, businessDate, formatDay, formatWindow, timelineRange } from '../time';
import { BookingStatusBadge, FeeChip } from './booking-badges';
import { BookingDetailSheet } from './booking-detail-sheet';
import { BookingFormSheet, type BookingDraft } from './booking-form-sheet';
import { BookingTimeline } from './booking-timeline';

export function BookingsView() {
  const me = useMe();
  const settings = useTenantSettings();
  const branchId = me.data?.user.branchId ?? null;
  if (me.isPending || settings.isPending) return <BookingsSkeleton />;
  if (!branchId) return <ErrorCard message="Could not find your branch. Sign in again." onRetry={() => void me.refetch()} />;
  if (settings.isError) return <ErrorCard message="Could not load the business day settings." onRetry={() => void settings.refetch()} />;
  return <Bookings branchId={branchId} cutoffHour={settings.data.cutoffHour} />;
}

/** Ticks once a minute so the "now" line and past slots stay current. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function Bookings({ branchId, cutoffHour }: { branchId: string; cutoffHour: number }) {
  const now = useNow();
  const today = businessDate(new Date(now), cutoffHour);
  const [date, setDate] = useState(today);
  const [showCancelled, setShowCancelled] = useState(false);
  const [form, setForm] = useState<{ booking: Booking | null; draft: BookingDraft } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const branch = useBranch(branchId);
  const tables = useTables(branchId);
  const bookings = useBookings(branchId, date);
  const archived = branch.data?.status === 'ARCHIVED';

  const all = useMemo(() => bookings.data ?? [], [bookings.data]);
  const shown = showCancelled ? all : all.filter((b) => b.status !== 'CANCELLED');
  const cancelledCount = all.length - all.filter((b) => b.status !== 'CANCELLED').length;
  // Tables in use, plus any switched-off table that still has a booking on this day.
  const rows = (tables.data ?? []).filter((t) => t.isActive || shown.some((b) => b.tableId === t.id));
  const range = timelineRange(date, cutoffHour, shown);
  const open = all.find((b) => b.id === openId) ?? null;
  const canBook = !archived && date >= today;
  const hasActiveTable = (tables.data ?? []).some((t) => t.isActive);

  const newBooking = (draft: Partial<BookingDraft> = {}) => setForm({ booking: null, draft: { date, ...draft } });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Bookings"
        description="Phone bookings per table. Tap a free slot to book it, or a booking to seat, change or cancel it."
        actions={
          <Button className="h-12 px-5 text-base" onClick={() => newBooking()} disabled={archived || !hasActiveTable}>
            <PlusIcon aria-hidden /> New booking
          </Button>
        }
      />

      {archived && (
        <div role="alert" className="flex items-center gap-3 rounded-[10px] border border-warn/40 bg-warn/12 px-4 py-3 text-warn">
          <ArchiveIcon className="size-5 shrink-0" aria-hidden />
          <p className="text-sm font-medium">This branch is archived: no new bookings. Existing ones can still be seated or cancelled.</p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2" role="group" aria-label="Day">
          <Button variant="outline" size="icon" className="size-12" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">
            <ChevronLeftIcon aria-hidden />
          </Button>
          <p className="min-w-44 text-center text-base font-semibold" aria-live="polite">
            {formatDay(date)}
          </p>
          <Button variant="outline" size="icon" className="size-12" onClick={() => setDate(addDays(date, 1))} aria-label="Next day">
            <ChevronRightIcon aria-hidden />
          </Button>
          <Button variant="ghost" className="h-12" onClick={() => setDate(today)} disabled={date === today}>
            Today
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="show-cancelled" checked={showCancelled} onCheckedChange={setShowCancelled} />
          <Label htmlFor="show-cancelled">
            Show cancelled{cancelledCount > 0 && <span className="font-mono text-ink-muted"> ({cancelledCount})</span>}
          </Label>
        </div>
      </div>

      {tables.isPending || (bookings.isPending && !bookings.data) ? (
        <Skeleton className="h-72 rounded-2xl" aria-label="Loading bookings" />
      ) : tables.isError || bookings.isError ? (
        <ErrorCard
          message="Could not load bookings."
          onRetry={() => {
            void tables.refetch();
            void bookings.refetch();
          }}
        />
      ) : rows.length === 0 ? (
        <EmptyState icon={TableIcon} title="No tables yet" description="Add your tables in the Tables tab first, then take bookings here." />
      ) : (
        <>
          <BookingTimeline
            tables={rows}
            bookings={shown}
            range={range}
            now={now}
            canBook={canBook}
            onSlot={(tableId, start) => newBooking({ tableId, start })}
            onOpen={(b) => setOpenId(b.id)}
          />
          <section aria-labelledby="day-list" className="flex flex-col gap-2">
            <h2 id="day-list" className="text-lg font-semibold">
              {shown.length === 0 ? 'No bookings' : `${shown.length} booking${shown.length === 1 ? '' : 's'}`}
            </h2>
            {shown.length === 0 ? (
              <EmptyState
                icon={CalendarDaysIcon}
                title="Nothing booked for this day"
                description={canBook ? 'Tap a free slot above or use New booking.' : 'No bookings were made for this day.'}
              />
            ) : (
              <ul className="flex flex-col gap-2">
                {shown.map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(b.id)}
                      className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-[10px] border bg-card px-4 py-3 text-left hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-saffron"
                    >
                      <span className="w-40 font-mono text-sm tabular-nums">{formatWindow(b)}</span>
                      <span className="w-14 font-mono font-semibold">{b.tableCode}</span>
                      <span className={b.status === 'CANCELLED' ? 'min-w-0 flex-1 truncate line-through' : 'min-w-0 flex-1 truncate'}>
                        {b.customerName}
                        {b.partySize ? <span className="text-ink-muted"> · {b.partySize} guests</span> : null}
                      </span>
                      {b.fee && <FeeChip fee={b.fee} />}
                      <BookingStatusBadge status={b.status} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <BookingFormSheet
        open={form !== null}
        onOpenChange={(o) => !o && setForm(null)}
        branchId={branchId}
        cutoffHour={cutoffHour}
        tables={tables.data ?? []}
        booking={form?.booking ?? null}
        draft={form?.draft ?? { date }}
      />
      <BookingDetailSheet
        booking={open}
        archived={archived}
        onClose={() => setOpenId(null)}
        onEdit={(b) => {
          setOpenId(null);
          setForm({ booking: b, draft: { date } });
        }}
      />
    </div>
  );
}

function BookingsSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading bookings">
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}
