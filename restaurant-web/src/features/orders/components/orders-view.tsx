'use client';

import { BanIcon, ChevronLeftIcon, ChevronRightIcon, ClipboardListIcon, SearchIcon, Undo2Icon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorCard } from '@/components/shared/error-card';
import { MoneyText } from '@/components/shared/money-text';
import { PageHeader } from '@/components/shared/page-header';
import { SegmentedControl } from '@/components/shared/segmented-control';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useBranches } from '@/features/branches/hooks';
import { formatDhakaDateTime } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import type { Order, OrderStatus } from '../api';
import { useOrderSearch } from '../hooks';
import { OrderStatusBadge, PaymentChip } from './order-badges';
import { ReasonDialog, type OrderAction } from './reason-dialog';

const PAGE_SIZE = 20;
const ALL = 'ALL';
const STATUS_FILTERS = [
  { value: ALL, label: 'All' },
  { value: 'PAID', label: 'Paid' },
  { value: 'VOIDED', label: 'Voided' },
  { value: 'REFUNDED', label: 'Refunded' },
] as const;

type Mode = 'counter' | 'admin';

/**
 * Orders list. Counter: own branch, Void + Refund. Admin (Q-005): any branch, Refund only.
 * Search runs on submit and is sent in a POST body, so phone numbers never reach a URL.
 */
export function OrdersView({ mode }: { mode: Mode }) {
  const [draft, setDraft] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<OrderStatus | typeof ALL>(ALL);
  const [branchId, setBranchId] = useState<string>(ALL);
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<{ order: Order; action: OrderAction } | null>(null);

  const query = useOrderSearch({
    page,
    pageSize: PAGE_SIZE,
    ...(q ? { q } : {}),
    ...(status !== ALL ? { status } : {}),
    ...(mode === 'admin' && branchId !== ALL ? { branchId } : {}),
  });
  const filtered = q !== '' || status !== ALL || branchId !== ALL;
  const base = mode === 'counter' ? '/counter/orders' : '/admin/orders';

  return (
    <>
      <PageHeader
        title="Orders"
        description={
          mode === 'counter'
            ? 'Sales at your branch, newest first. Open one to reprint, void or refund it.'
            : 'Sales at every branch. Open one to see the receipt or refund it.'
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <form
          role="search"
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setQ(draft.trim());
            setPage(1);
          }}
        >
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" aria-hidden />
            <Input
              type="search"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Receipt no. or phone"
              aria-label="Search orders by receipt number or phone"
              className="h-12 w-64 pl-9"
              maxLength={40}
            />
          </div>
          <Button type="submit" variant="outline" className="h-12">
            Search
          </Button>
          {q && (
            <Button
              type="button"
              variant="ghost"
              className="h-12"
              onClick={() => {
                setDraft('');
                setQ('');
                setPage(1);
              }}
            >
              <XIcon aria-hidden /> Clear
            </Button>
          )}
        </form>
        {mode === 'admin' && (
          <BranchFilter
            value={branchId}
            onChange={(v) => {
              setBranchId(v);
              setPage(1);
            }}
          />
        )}
        <SegmentedControl
          label="Filter by status"
          options={STATUS_FILTERS}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        />
      </div>

      {query.isPending ? (
        <LoadingRows />
      ) : query.isError ? (
        <ErrorCard message="Could not load orders." onRetry={() => void query.refetch()} />
      ) : query.data.data.length === 0 ? (
        filtered ? (
          <EmptyState icon={SearchIcon} title="No orders match" description="Check the receipt number or phone, or change the filters." />
        ) : (
          <EmptyState
            icon={ClipboardListIcon}
            title="No orders yet"
            description={mode === 'counter' ? 'Sales you charge on New sale show up here.' : 'Sales from your counters show up here.'}
            action={
              mode === 'counter' ? (
                <Button render={<Link href="/counter" />} nativeButton={false} className="min-h-12">
                  Start a sale
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <>
          <ul className={cn('flex flex-col gap-2', query.isFetching && 'opacity-70')}>
            {query.data.data.map((o) => (
              <OrderRow key={o.id} order={o} href={`${base}/${o.id}`} mode={mode} onAction={(action) => setPending({ order: o, action })} />
            ))}
          </ul>
          <Pagination page={page} total={query.data.meta.total} onPage={setPage} />
        </>
      )}

      <ReasonDialog order={pending?.order ?? null} action={pending?.action ?? 'refund'} onClose={() => setPending(null)} />
    </>
  );
}

function OrderRow({ order, href, mode, onAction }: { order: Order; href: string; mode: Mode; onAction: (a: OrderAction) => void }) {
  const paid = order.status === 'PAID';
  const count = order.items.reduce((n, i) => n + i.quantity, 0);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[10px] border bg-card px-4 py-3">
      <Link href={href} className="min-w-0 flex-1 rounded-md focus-visible:outline-2 focus-visible:outline-saffron" aria-label={`Open receipt ${order.receiptNo}`}>
        <p className={cn('font-mono font-semibold tabular-nums', !paid && 'text-ink-muted line-through')}>{order.receiptNo}</p>
        <p className="text-xs text-ink-muted">
          {formatDhakaDateTime(order.createdAt)} · {count} {count === 1 ? 'item' : 'items'} · {order.createdByName}
        </p>
      </Link>
      <div className="flex flex-wrap gap-1">
        {order.payments.map((p) => (
          <PaymentChip key={p.method} method={p.method} />
        ))}
      </div>
      <OrderStatusBadge status={order.status} />
      <MoneyText minor={order.total} className="w-28 text-right text-base font-medium" />
      {paid && (
        <div className="flex gap-1">
          {mode === 'counter' && (
            <Button
              variant="outline"
              className="min-h-12 border-chili/50 text-chili hover:text-chili"
              onClick={() => onAction('void')}
              aria-label={`Void ${order.receiptNo}`}
            >
              <BanIcon aria-hidden /> Void
            </Button>
          )}
          <Button
            variant="outline"
            className="min-h-12 border-chili/50 text-chili hover:text-chili"
            onClick={() => onAction('refund')}
            aria-label={`Refund ${order.receiptNo}`}
          >
            <Undo2Icon aria-hidden /> Refund
          </Button>
        </div>
      )}
    </li>
  );
}

function BranchFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const branches = useBranches('ALL');
  const items = [
    { value: ALL, label: 'All branches' },
    ...(branches.data ?? []).map((b) => ({ value: b.id, label: b.status === 'ARCHIVED' ? `${b.name} (archived)` : b.name })),
  ];
  return (
    <Select items={items} value={value} onValueChange={(v) => typeof v === 'string' && onChange(v)}>
      <SelectTrigger className="h-12 w-52" aria-label="Filter by branch">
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

function Pagination({ page, total, onPage }: { page: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (pages === 1) return null;
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  return (
    <nav aria-label="Order pages" className="mt-4 flex items-center justify-end gap-3 text-sm text-ink-muted">
      <span className="font-mono tabular-nums">
        {from}–{to} of {total}
      </span>
      <Button variant="outline" className="size-12" onClick={() => onPage(page - 1)} disabled={page === 1} aria-label="Previous page">
        <ChevronLeftIcon aria-hidden />
      </Button>
      <Button variant="outline" className="size-12" onClick={() => onPage(page + 1)} disabled={page >= pages} aria-label="Next page">
        <ChevronRightIcon aria-hidden />
      </Button>
    </nav>
  );
}

function LoadingRows() {
  return (
    <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading orders">
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-16 rounded-[10px]" />
      ))}
    </div>
  );
}
