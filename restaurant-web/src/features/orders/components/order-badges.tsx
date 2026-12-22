import { BanIcon, CheckCircle2Icon, Undo2Icon } from 'lucide-react';
import { StatusBadge } from '@/components/shared/status-badge';
import { cn } from '@/lib/utils';
import type { OrderStatus, PaymentMethod } from '../api';
import { METHOD_LABELS } from '../payments';

const STATUS = {
  PAID: { icon: CheckCircle2Icon, label: 'Paid', tone: 'herb' },
  VOIDED: { icon: BanIcon, label: 'Voided', tone: 'chili' },
  REFUNDED: { icon: Undo2Icon, label: 'Refunded', tone: 'warn' },
} as const;

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const s = STATUS[status];
  return <StatusBadge icon={s.icon} label={s.label} tone={s.tone} />;
}

const DOT: Record<PaymentMethod, string> = {
  CASH: 'bg-pay-cash',
  BKASH: 'bg-pay-bkash',
  NAGAD: 'bg-pay-nagad',
  CARD: 'bg-pay-card',
};

/** Method name with its brand dot (never colour alone). */
export function PaymentChip({ method, className }: { method: PaymentMethod; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium', className)}>
      <span className={cn('size-2 rounded-full', DOT[method])} aria-hidden />
      {METHOD_LABELS[method]}
    </span>
  );
}
