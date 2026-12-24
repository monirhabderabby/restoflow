import type { Branding } from '@/features/tenant/branding';
import { formatDhakaDateTime } from '@/lib/datetime';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { OrderDetail } from '../api';
import { METHOD_LABELS } from '../payments';

/**
 * The printable receipt: 80 mm wide on screen and paper (`.receipt-print`, see globals.css).
 * Everything comes from the order's snapshots, never from today's menu.
 */
export function Receipt({ order, branding }: { order: OrderDetail; branding: Branding }) {
  const reversed = order.status !== 'PAID';
  return (
    <article
      aria-label={`Receipt ${order.receiptNo}`}
      className="receipt-print mx-auto w-[80mm] max-w-full overflow-hidden rounded-[10px] border bg-card p-5 font-mono text-[13px] leading-relaxed tabular-nums shadow-sm"
    >
      <header className="flex flex-col items-center gap-1 border-b border-dashed pb-3 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- printed receipts need a plain img (no Next loader) */}
        <img src={branding.logoUrl} alt="" className="mb-1 size-14 rounded-md object-contain" />
        <p className="font-heading text-base font-bold">{branding.name}</p>
        <p className="text-xs text-ink-muted">{branding.hqAddress}</p>
        <p className="mt-1 text-xs">
          {order.branch.name} · {order.branch.address}
          {order.branch.phone ? ` · ${order.branch.phone}` : ''}
        </p>
      </header>

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 border-b border-dashed py-3 text-xs">
        <dt className="text-ink-muted">Receipt</dt>
        <dd className="text-right font-semibold">{order.receiptNo}</dd>
        <dt className="text-ink-muted">Date</dt>
        <dd className="text-right">{formatDhakaDateTime(order.createdAt)}</dd>
        <dt className="text-ink-muted">Served by</dt>
        <dd className="truncate text-right">{order.createdByName}</dd>
        {order.customerPhone && (
          <>
            <dt className="text-ink-muted">Customer</dt>
            <dd className="text-right">{order.customerPhone}</dd>
          </>
        )}
      </dl>

      {reversed && (
        <div role="status" className="my-3 -rotate-3 border-y-4 border-chili py-1.5 text-center text-chili">
          <p className="font-heading text-2xl font-bold tracking-widest">{order.status === 'VOIDED' ? 'VOID' : 'REFUNDED'}</p>
          {order.statusReason && <p className="px-2 text-xs break-words">Reason: {order.statusReason}</p>}
        </div>
      )}

      <table className="w-full border-b border-dashed text-xs">
        <caption className="sr-only">Items</caption>
        <thead>
          <tr className="text-ink-muted">
            <th scope="col" className="py-2 text-left font-normal">Item</th>
            <th scope="col" className="py-2 text-right font-normal">Amount</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((i) => (
            <tr key={i.menuItemId} className="align-top">
              <td className="pb-2">
                <span className="block font-sans text-[13px]">{i.name}</span>
                <span className="text-ink-muted">
                  {i.quantity} × {formatMoney(i.unitPrice)}
                </span>
              </td>
              <td className="pb-2 text-right">{formatMoney(i.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="grid grid-cols-[1fr_auto] gap-x-3 border-b border-dashed py-3">
        <dt className="text-ink-muted">Subtotal</dt>
        <dd className="text-right">{formatMoney(order.subtotal)}</dd>
        <dt className="text-base font-bold">Total</dt>
        <dd className={cn('text-right text-base font-bold', reversed && 'line-through')}>{formatMoney(order.total)}</dd>
        {order.advanceCredit > 0 && (
          <>
            <dt className="text-ink-muted">Booking advance</dt>
            <dd className="text-right">−{formatMoney(order.advanceCredit)}</dd>
            <dt className="font-semibold">Balance paid</dt>
            <dd className="text-right font-semibold">{formatMoney(order.total - order.advanceCredit)}</dd>
          </>
        )}
      </dl>

      <dl className="grid grid-cols-[1fr_auto] gap-x-3 pt-3 text-xs">
        {order.payments.map((p) => (
          <div key={p.method} className="contents">
            <dt>Paid · {METHOD_LABELS[p.method]}</dt>
            <dd className="text-right">{formatMoney(p.amount)}</dd>
          </div>
        ))}
        {order.status === 'REFUNDED' && order.advanceRefund && (
          <>
            <dt>Advance returned</dt>
            <dd className="text-right">{formatMoney(order.advanceRefund.returned)}</dd>
            <dt>Advance kept (20%)</dt>
            <dd className="text-right">{formatMoney(order.advanceRefund.kept)}</dd>
          </>
        )}
      </dl>
      <p className="mt-4 text-center text-xs text-ink-muted">Thank you!</p>
    </article>
  );
}
