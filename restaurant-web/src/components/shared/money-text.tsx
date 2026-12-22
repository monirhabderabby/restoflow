import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';

/** Mono, tabular ৳ amount from integer poisha (design.md §5). */
export function MoneyText({ minor, className }: { minor: number; className?: string }) {
  return <span className={cn('font-mono tabular-nums', className)}>{formatMoney(minor)}</span>;
}
