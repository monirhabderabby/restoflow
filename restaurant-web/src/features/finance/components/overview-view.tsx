'use client';

import { ArrowRightIcon, LayoutDashboardIcon } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorCard } from '@/components/shared/error-card';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { useFinanceSummary } from '../hooks';
import { PaymentBreakdown } from './payment-breakdown';
import { BranchTable, FinanceSkeleton, HeadlineStats, isQuiet } from './summary-sections';

/** Admin home: today's business day across all branches. */
export function OverviewView() {
  const query = useFinanceSummary({ branchId: 'all', period: 'day' });
  return (
    <>
      <PageHeader
        title="Overview"
        description={query.data ? `Today, ${query.data.range.label}, at all branches.` : 'Today at all branches.'}
        actions={
          <Button render={<Link href="/admin/finance" />} nativeButton={false} variant="outline">
            Open finance <ArrowRightIcon aria-hidden />
          </Button>
        }
      />
      {query.isPending ? (
        <FinanceSkeleton />
      ) : query.isError ? (
        <ErrorCard message="Could not load today's figures." onRetry={() => void query.refetch()} />
      ) : isQuiet(query.data) ? (
        <EmptyState icon={LayoutDashboardIcon} title="No sales yet today" description="Sales from your counters show up here." />
      ) : (
        <div className="space-y-4">
          <HeadlineStats summary={query.data} />
          <div className="grid items-start gap-4 xl:grid-cols-2">
            <PaymentBreakdown summary={query.data} />
            <BranchTable summary={query.data} />
          </div>
        </div>
      )}
    </>
  );
}
