'use client';

import { ArrowLeftIcon, BanIcon, PlusIcon, PrinterIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ErrorCard } from '@/components/shared/error-card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTenant } from '@/features/tenant/tenant-provider';
import { ApiError } from '@/lib/api-client';
import { useOrder } from '../hooks';
import { VoidDialog } from './void-dialog';
import { Receipt } from './receipt';

/**
 * Receipt screen for counter and admin. Counter: Void on paid orders, and "New sale" right after a
 * checkout. Admin: view and print only (Q-007: orders are never refunded).
 */
export function OrderReceiptPage({ id, mode, justSold = false }: { id: string; mode: 'counter' | 'admin'; justSold?: boolean }) {
  const branding = useTenant();
  const query = useOrder(id);
  const [voiding, setVoiding] = useState(false);
  const newSale = useRef<HTMLAnchorElement>(null);
  const loaded = query.isSuccess;
  // Right after a sale the cashier's next tap is "New sale" (design.md §4): focus it.
  useEffect(() => {
    if (justSold && loaded) newSale.current?.focus();
  }, [justSold, loaded]);
  const back = mode === 'counter' ? '/counter/orders' : '/admin/orders';

  if (query.isPending) {
    return <Skeleton className="mx-auto h-[520px] w-[80mm] max-w-full rounded-[10px]" aria-label="Loading receipt" />;
  }
  if (query.isError) {
    const missing = query.error instanceof ApiError && (query.error.status === 404 || query.error.status === 403);
    return (
      <div className="flex justify-center">
        <ErrorCard
          message={missing ? 'This order was not found.' : 'Could not load the receipt.'}
          onRetry={missing ? undefined : () => void query.refetch()}
        />
      </div>
    );
  }

  const order = query.data;
  const paid = order.status === 'PAID';
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex w-full max-w-xl flex-wrap items-center justify-center gap-2 print:hidden">
        {justSold ? (
          <Button
            render={<Link href="/counter" ref={newSale} />}
            nativeButton={false}
            className="h-14 bg-saffron px-6 text-lg font-semibold text-foreground hover:bg-saffron/90"
          >
            <PlusIcon aria-hidden /> New sale
          </Button>
        ) : (
          <Button render={<Link href={back} />} nativeButton={false} variant="ghost" className="min-h-12">
            <ArrowLeftIcon aria-hidden /> All orders
          </Button>
        )}
        <Button variant="outline" className="min-h-12" onClick={() => window.print()}>
          <PrinterIcon aria-hidden /> Print
        </Button>
        {paid && mode === 'counter' && (
          <Button variant="outline" className="min-h-12 border-chili/50 text-chili hover:text-chili" onClick={() => setVoiding(true)}>
            <BanIcon aria-hidden /> Void
          </Button>
        )}
      </div>
      {justSold && (
        <p role="status" className="text-sm text-herb print:hidden">
          Sale saved as <span className="font-mono font-semibold">{order.receiptNo}</span>.
        </p>
      )}
      <Receipt order={order} branding={branding} />
      <VoidDialog order={voiding ? order : null} onClose={() => setVoiding(false)} />
    </div>
  );
}
