import { ArchiveIcon, BanIcon, Undo2Icon, type LucideIcon } from 'lucide-react';
import { MoneyText } from '@/components/shared/money-text';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { Skeleton } from '@/components/ui/skeleton';
import type { FinanceSummary } from '../api';

/** Nothing sold, reversed or collected: the screen shows an empty state instead of zeros. */
export const isQuiet = (s: FinanceSummary): boolean =>
  s.orderCount === 0 && s.voided.count === 0 && s.refunded.count === 0 && s.bookingFees.total === 0;

export function HeadlineStats({ summary }: { summary: FinanceSummary }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Gross paid sales" value={<MoneyText minor={summary.grossPaidSales} />} />
      <StatCard label="Orders" value={summary.orderCount.toLocaleString('en-BD')} />
      <StatCard label="Average order" value={<MoneyText minor={summary.averageOrderValue} />} />
      <StatCard label="Booking fees" value={<MoneyText minor={summary.bookingFees.total} />} />
    </dl>
  );
}

/** Refunds were removed (Q-007): that row only shows for periods with older refunded orders. */
export function ReversedPanel({ summary }: { summary: FinanceSummary }) {
  const hasRefunds = summary.refunded.count > 0;
  return (
    <section aria-labelledby="reversed-heading" className="rounded-[10px] border border-l-[3px] border-l-chili bg-card p-5">
      <h2 id="reversed-heading" className="text-lg font-semibold">
        {hasRefunds ? 'Voided and refunded' : 'Voided'}
      </h2>
      <p className="mt-1 text-sm text-ink-muted">Not part of paid sales. Shown on the day of the original sale.</p>
      <dl className="mt-3 divide-y text-sm">
        <ReversedRow icon={BanIcon} label="Voided" {...summary.voided} />
        {hasRefunds && <ReversedRow icon={Undo2Icon} label="Refunded" {...summary.refunded} />}
      </dl>
    </section>
  );
}

function ReversedRow({ icon: Icon, label, count, total }: { icon: LucideIcon; label: string; count: number; total: number }) {
  return (
    <div className="flex items-center gap-2 py-2">
      <dt className="flex flex-1 items-center gap-2">
        <Icon className="size-4 text-chili" strokeWidth={1.75} aria-hidden /> {label}
      </dt>
      <dd className="text-ink-muted">
        {count} {count === 1 ? 'order' : 'orders'}
      </dd>
      <dd className="w-32 text-right">
        <MoneyText minor={total} />
      </dd>
    </div>
  );
}

export function BookingFeesPanel({ summary }: { summary: FinanceSummary }) {
  const { ADVANCE, CHARGE, total } = summary.bookingFees;
  const rows = [
    { label: 'Advances', minor: ADVANCE },
    { label: 'Charges', minor: CHARGE },
  ];
  return (
    <section aria-labelledby="fees-heading" className="rounded-[10px] border bg-card p-5">
      <h2 id="fees-heading" className="text-lg font-semibold">
        Booking fees collected
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        Shown on the day collected. Money given back is left out; the 20% kept from a returned advance is counted.
      </p>
      <dl className="mt-3 divide-y text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex justify-between py-2">
            <dt>{r.label}</dt>
            <dd>
              <MoneyText minor={r.minor} />
            </dd>
          </div>
        ))}
        <div className="flex justify-between py-2 font-semibold">
          <dt>Total</dt>
          <dd>
            <MoneyText minor={total} />
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function BranchTable({ summary }: { summary: FinanceSummary }) {
  return (
    <section aria-labelledby="branches-heading" className="rounded-[10px] border bg-card p-5">
      <h2 id="branches-heading" className="text-lg font-semibold">
        By branch
      </h2>
      <table className="mt-3 w-full text-sm">
        <caption className="sr-only">Paid sales per branch</caption>
        <thead>
          <tr className="border-b text-left text-xs text-ink-muted">
            <th scope="col" className="py-2 font-medium">Branch</th>
            <th scope="col" className="py-2 text-right font-medium">Orders</th>
            <th scope="col" className="py-2 text-right font-medium">Gross paid sales</th>
          </tr>
        </thead>
        <tbody>
          {summary.perBranch.map((b) => (
            <tr key={b.branchId} className="border-b last:border-0">
              <th scope="row" className="py-2 text-left font-normal">
                <span className="mr-2">{b.name}</span>
                {b.status === 'ARCHIVED' && <StatusBadge icon={ArchiveIcon} label="Archived" tone="warn" />}
              </th>
              <td className="py-2 text-right font-mono tabular-nums">{b.orderCount}</td>
              <td className="py-2 text-right">
                <MoneyText minor={b.grossPaidSales} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function FinanceSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading finance figures" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-[10px]" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-[10px]" />
    </div>
  );
}
