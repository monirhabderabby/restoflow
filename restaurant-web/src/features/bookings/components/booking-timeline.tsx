'use client';

import { useEffect, useRef } from 'react';
import type { DiningTable } from '@/features/tables/api';
import { cn } from '@/lib/utils';
import type { Booking, BookingStatus } from '../api';
import { dhakaParts, formatClock, formatWindow, formatWindowShort, hourLabel } from '../time';
import { BOOKING_STATUS } from './booking-badges';

const SLOT_PX = 44; // one 30-minute column
const SLOT_MS = 30 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const BLOCK: Record<BookingStatus, string> = {
  BOOKED: 'border-tamarind bg-tamarind/15 hover:bg-tamarind/25',
  SEATED: 'border-herb bg-herb/15 hover:bg-herb/25',
  COMPLETED: 'border-ink-faint bg-surface-sunken text-ink-muted',
  CANCELLED: 'border-dashed border-ink-faint bg-card text-ink-muted line-through opacity-70',
};

/**
 * Day timeline (design.md §4 Counter): rows are tables, columns are 30-minute slots. Tapping a free
 * slot starts a booking there; tapping a block opens it. Slots stay out of the tab order (there are
 * hundreds); keyboard users use "New booking" and the booking list below.
 */
export function BookingTimeline({
  tables,
  bookings,
  range,
  now,
  canBook,
  onSlot,
  onOpen,
}: {
  tables: DiningTable[];
  bookings: Booking[];
  range: { dayStart: number; fromHour: number; toHour: number };
  now: number;
  canBook: boolean;
  onSlot: (tableId: string, start: string) => void;
  onOpen: (b: Booking) => void;
}) {
  const origin = range.dayStart + range.fromHour * HOUR_MS;
  const slots = (range.toHour - range.fromHour) * 2;
  const width = slots * SLOT_PX;
  const px = (ms: number) => ((ms - origin) / SLOT_MS) * SLOT_PX;
  const nowX = now >= origin && now < origin + slots * SLOT_MS ? px(now) : null;

  // When the day changes, start the view at "now" (today) or at the first booking, an hour early.
  const scroller = useRef<HTMLDivElement>(null);
  const firstStart = bookings.reduce((min, b) => Math.min(min, Date.parse(b.startAt)), Infinity);
  const focusX = nowX ?? (Number.isFinite(firstStart) ? px(firstStart) : 0);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = Math.max(0, focusX - 2 * SLOT_PX);
    // Only on a new day: later data changes must not yank the view away from where staff scrolled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.dayStart]);

  return (
    <div ref={scroller} role="region" aria-label="Table timeline" tabIndex={0} className="overflow-x-auto rounded-2xl border bg-card focus-visible:outline-2 focus-visible:outline-saffron">
      {/* w-max: the grid box must be as wide as its columns, or the sticky table column stops sticking. */}
      <div className="grid w-max" style={{ gridTemplateColumns: `5.5rem ${width}px` }}>
        <div className="sticky left-0 z-20 border-r border-b bg-card" />
        <div className="relative h-9 border-b" aria-hidden>
          {Array.from({ length: range.toHour - range.fromHour }, (_, i) => (
            <span
              key={i}
              className={cn('absolute top-2 font-mono text-xs text-ink-muted', i === 0 ? 'translate-x-1' : '-translate-x-1/2')}
              style={{ left: i * 2 * SLOT_PX }}
            >
              {hourLabel(new Date(origin + i * HOUR_MS).getUTCHours() + 6)}
            </span>
          ))}
        </div>

        {tables.map((t) => {
          const rows = bookings.filter((b) => b.tableId === t.id);
          return (
            <div key={t.id} className="contents">
              <div className="sticky left-0 z-20 flex h-16 flex-col justify-center border-r border-b bg-card px-3">
                <span className="font-mono font-semibold">{t.code}</span>
                <span className="text-xs text-ink-muted">{t.isActive ? `${t.capacity} seats` : 'Not in use'}</span>
              </div>
              <div className={cn('relative h-16 border-b', !t.isActive && 'bg-surface-sunken')}>
                {Array.from({ length: slots }, (_, i) => {
                  const start = origin + i * SLOT_MS;
                  const open = canBook && t.isActive && start + SLOT_MS > now;
                  const time = dhakaParts(new Date(start)).time;
                  return (
                    <button
                      key={i}
                      type="button"
                      tabIndex={-1}
                      disabled={!open}
                      onClick={() => onSlot(t.id, time)}
                      aria-label={`New booking at ${t.code}, ${formatClock(new Date(start).toISOString())}`}
                      className={cn(
                        'absolute inset-y-0 border-r border-dashed border-border/70 hover:bg-saffron/15 disabled:pointer-events-none',
                        i % 2 === 1 && 'border-solid',
                      )}
                      style={{ left: i * SLOT_PX, width: SLOT_PX }}
                    />
                  );
                })}
                {rows.map((b) => {
                  const left = Math.max(0, px(Date.parse(b.startAt)));
                  const right = Math.min(width, px(Date.parse(b.endAt)));
                  const cancelled = b.status === 'CANCELLED';
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onOpen(b)}
                      aria-label={`${t.code}, ${formatWindow(b)}, ${b.customerName}, ${BOOKING_STATUS[b.status].label}`}
                      className={cn(
                        'absolute z-10 flex flex-col justify-center overflow-hidden rounded-md border border-l-[3px] px-2 text-left text-xs focus-visible:outline-2 focus-visible:outline-saffron',
                        cancelled ? 'top-9 bottom-1' : 'inset-y-1',
                        BLOCK[b.status],
                      )}
                      style={{ left: left + 1, width: Math.max(right - left - 2, 24) }}
                    >
                      <span className="truncate font-medium">{b.customerName}</span>
                      {!cancelled && <span className="truncate font-mono text-[11px] text-ink-muted">{formatWindowShort(b)}</span>}
                    </button>
                  );
                })}
                {nowX !== null && (
                  <span className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-chili" style={{ left: nowX }} aria-hidden />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
