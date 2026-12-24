import { MoneyText } from '@/components/shared/money-text';
import { PAYMENT_METHODS, type PaymentMethod } from '@/features/orders/api';
import { PaymentChip } from '@/features/orders/components/order-badges';
import { METHOD_LABELS } from '@/features/orders/payments';
import { formatMoney, sumMinor } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { FinanceSummary } from '../api';
import { shareLabel } from '../period';

const FILL: Record<PaymentMethod, string> = {
  CASH: 'bg-pay-cash text-white',
  BKASH: 'bg-pay-bkash text-white',
  NAGAD: 'bg-pay-nagad text-foreground',
  CARD: 'bg-pay-card text-white',
};
/** Below this share the percentage does not fit inside its block; the table still has it. */
const MIN_LABEL_SHARE = 0.1;

/** Stacked bar of money taken per method, with the table that reconciles it to gross sales (DC-4). */
export function PaymentBreakdown({ summary }: { summary: FinanceSummary }) {
  const { paymentTotals, advanceCreditsApplied, grossPaidSales } = summary;
  const taken = sumMinor(PAYMENT_METHODS.map((m) => paymentTotals[m]));
  const used = PAYMENT_METHODS.filter((m) => paymentTotals[m] > 0);

  return (
    <section aria-labelledby="payments-heading" className="rounded-[10px] border bg-card p-5">
      <h2 id="payments-heading" className="text-lg font-semibold">
        Payment methods
      </h2>
      {used.length > 0 && (
        <ul aria-label="Share of money taken per method" className="mt-4 flex h-7 gap-0.5">
          {used.map((m, i) => {
            const share = paymentTotals[m] / taken;
            return (
              <li
                key={m}
                tabIndex={0}
                aria-label={`${METHOD_LABELS[m]}: ${formatMoney(paymentTotals[m])}, ${shareLabel(paymentTotals[m], taken)}`}
                style={{ flexGrow: share, flexBasis: 0 }}
                className={cn('group relative min-w-1 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron', FILL[m])}
              >
                {share >= MIN_LABEL_SHARE && (
                  <span className="flex h-full items-center px-2 font-mono text-xs font-medium tabular-nums">{shareLabel(paymentTotals[m], taken)}</span>
                )}
                <span
                  className={cn(
                    'pointer-events-none absolute bottom-full z-10 mb-2 hidden rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap text-popover-foreground shadow-md group-hover:block group-focus-visible:block',
                    i >= used.length / 2 ? 'right-0' : 'left-0',
                  )}
                >
                  {METHOD_LABELS[m]} · <MoneyText minor={paymentTotals[m]} /> · {shareLabel(paymentTotals[m], taken)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <table className="mt-4 w-full text-sm">
        <caption className="sr-only">Money taken per payment method</caption>
        <thead>
          <tr className="border-b text-left text-xs text-ink-muted">
            <th scope="col" className="py-2 font-medium">Method</th>
            <th scope="col" className="py-2 text-right font-medium">Share</th>
            <th scope="col" className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {PAYMENT_METHODS.map((m) => (
            <tr key={m} className="border-b">
              <th scope="row" className="py-2 text-left font-normal">
                <PaymentChip method={m} />
              </th>
              <td className="py-2 text-right font-mono text-ink-muted tabular-nums">{shareLabel(paymentTotals[m], taken)}</td>
              <td className="py-2 text-right">
                <MoneyText minor={paymentTotals[m]} />
              </td>
            </tr>
          ))}
          {advanceCreditsApplied > 0 && (
            <tr className="border-b">
              <th scope="row" colSpan={2} className="py-2 text-left font-normal">
                Booking advances used on bills
              </th>
              <td className="py-2 text-right">
                <MoneyText minor={advanceCreditsApplied} />
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={2} className="pt-3 text-left font-semibold">
              Gross paid sales
            </th>
            <td className="pt-3 text-right">
              <MoneyText minor={grossPaidSales} className="font-semibold" />
            </td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}
