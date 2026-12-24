'use client';

import { ChartNoAxesColumnIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorCard } from '@/components/shared/error-card';
import { PageHeader } from '@/components/shared/page-header';
import { SegmentedControl } from '@/components/shared/segmented-control';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { hourLabel } from '@/features/bookings/time';
import { useBranches } from '@/features/branches/hooks';
import { cn } from '@/lib/utils';
import type { Period } from '../api';
import { useFinanceSummary } from '../hooks';
import { shiftDate } from '../period';
import { PaymentBreakdown } from './payment-breakdown';
import { BookingFeesPanel, BranchTable, FinanceSkeleton, HeadlineStats, isQuiet, ReversedPanel } from './summary-sections';

const PERIOD_OPTIONS = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
] as const;

/** Branch (or all-branch) statement for a business day, Saturday-to-Friday week, or month. */
export function FinanceView() {
  const [branchId, setBranchId] = useState('all');
  const [period, setPeriod] = useState<Period>('day');
  const [date, setDate] = useState<string | undefined>(undefined);
  const query = useFinanceSummary({ branchId, period, ...(date ? { date } : {}) });
  const summary = query.data;
  // Until a date is picked the server decides what "today" is (business day).
  const shownDate = date ?? summary?.range.date ?? '';

  return (
    <>
      <PageHeader title="Finance" description="Paid sales, payment methods and booking fees per business day, week or month." />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <SegmentedControl label="Period" options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label={`Previous ${period}`}
            disabled={!shownDate}
            onClick={() => setDate(shiftDate(shownDate, period, -1))}
          >
            <ChevronLeftIcon aria-hidden />
          </Button>
          <Input
            type="date"
            aria-label="Date"
            className="w-40 bg-card font-mono"
            min="2000-01-01"
            max="2100-12-31"
            value={shownDate}
            onChange={(e) => setDate(e.target.value || undefined)}
          />
          <Button
            variant="outline"
            size="icon"
            aria-label={`Next ${period}`}
            disabled={!shownDate}
            onClick={() => setDate(shiftDate(shownDate, period, 1))}
          >
            <ChevronRightIcon aria-hidden />
          </Button>
          <Button variant="ghost" disabled={date === undefined} onClick={() => setDate(undefined)}>
            Today
          </Button>
        </div>
        <BranchSelect value={branchId} onChange={setBranchId} />
      </div>

      {query.isPending ? (
        <FinanceSkeleton />
      ) : query.isError || !summary ? (
        <ErrorCard message="Could not load the finance figures." onRetry={() => void query.refetch()} />
      ) : (
        <div className={cn('space-y-4', query.isPlaceholderData && 'opacity-60')} aria-busy={query.isPlaceholderData}>
          <p className="text-sm text-ink-muted" aria-live="polite">
            <span className="font-medium text-foreground">{summary.range.label}</span> · each day runs {hourLabel(summary.range.cutoffHour)} to{' '}
            {hourLabel(summary.range.cutoffHour)}
          </p>
          {isQuiet(summary) ? (
            <EmptyState icon={ChartNoAxesColumnIcon} title="No sales in this period" description="Pick another date, period or branch to see its figures." />
          ) : (
            <>
              <HeadlineStats summary={summary} />
              <div className="grid items-start gap-4 xl:grid-cols-2">
                <PaymentBreakdown summary={summary} />
                <div className="space-y-4">
                  <ReversedPanel summary={summary} />
                  <BookingFeesPanel summary={summary} />
                </div>
              </div>
              {summary.branchScope === 'all' && <BranchTable summary={summary} />}
            </>
          )}
        </div>
      )}
    </>
  );
}

function BranchSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const branches = useBranches('ALL');
  const items = [
    { value: 'all', label: 'All branches' },
    ...(branches.data ?? []).map((b) => ({ value: b.id, label: b.status === 'ARCHIVED' ? `${b.name} (archived)` : b.name })),
  ];
  return (
    <Select items={items} value={value} onValueChange={(v) => typeof v === 'string' && onChange(v)}>
      <SelectTrigger className="w-52 bg-card" aria-label="Branch">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i.value} value={i.value}>
            {i.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
