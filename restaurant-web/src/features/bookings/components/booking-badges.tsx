import { CalendarClockIcon, CheckCircle2Icon, UtensilsIcon, XCircleIcon, type LucideIcon } from 'lucide-react';
import { StatusBadge } from '@/components/shared/status-badge';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { Booking, BookingStatus } from '../api';

export const BOOKING_STATUS: Record<
  BookingStatus,
  { label: string; icon: LucideIcon; tone: 'tamarind' | 'herb' | 'muted' | 'chili' }
> = {
  BOOKED: { label: 'Booked', icon: CalendarClockIcon, tone: 'tamarind' },
  SEATED: { label: 'Seated', icon: UtensilsIcon, tone: 'herb' },
  COMPLETED: { label: 'Completed', icon: CheckCircle2Icon, tone: 'muted' },
  CANCELLED: { label: 'Cancelled', icon: XCircleIcon, tone: 'chili' },
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const s = BOOKING_STATUS[status];
  return <StatusBadge icon={s.icon} label={s.label} tone={s.tone} />;
}

/**
 * "Advance ৳500.00" / "Charge ৳200.00"; a returned fee is struck through, with what went back
 * and, for an advance, what was kept (Q-006).
 */
export function FeeChip({ fee, className }: { fee: NonNullable<Booking['fee']>; className?: string }) {
  const returned = fee.returnedAt !== null;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium', className)}>
      {fee.type === 'ADVANCE' ? 'Advance' : 'Charge'}{' '}
      <span className={cn('font-mono tabular-nums', returned && 'line-through')}>{formatMoney(fee.amount)}</span>
      {returned && (
        <span className="text-ink-muted">
          {fee.refund.kept > 0 ? `${formatMoney(fee.refund.returned)} returned, ${formatMoney(fee.refund.kept)} kept` : 'returned'}
        </span>
      )}
    </span>
  );
}
