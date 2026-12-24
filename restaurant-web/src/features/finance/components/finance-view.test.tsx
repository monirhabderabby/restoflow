import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FinanceSummary } from '../api';
import { FinanceView } from './finance-view';
import { OverviewView } from './overview-view';

const summary: FinanceSummary = {
  range: { from: '2026-12-21T22:00:00.000Z', to: '2026-12-22T22:00:00.000Z', date: '2026-12-22', label: '22 Dec 2026', cutoffHour: 4 },
  branchScope: 'all',
  grossPaidSales: 100000,
  orderCount: 3,
  averageOrderValue: 33333,
  paymentTotals: { CASH: 60000, BKASH: 19500, NAGAD: 0, CARD: 500 },
  advanceCreditsApplied: 20000,
  voided: { count: 1, total: 4500 },
  refunded: { count: 2, total: 9000 },
  bookingFees: { ADVANCE: 10000, CHARGE: 5000, total: 15000 },
  perBranch: [
    { branchId: 'b1', name: 'Gulshan', status: 'ACTIVE', grossPaidSales: 100000, orderCount: 3 },
    { branchId: 'b2', name: 'Old town', status: 'ARCHIVED', grossPaidSales: 0, orderCount: 0 },
  ],
};
const quiet: FinanceSummary = {
  ...summary,
  grossPaidSales: 0,
  orderCount: 0,
  averageOrderValue: 0,
  paymentTotals: { CASH: 0, BKASH: 0, NAGAD: 0, CARD: 0 },
  advanceCreditsApplied: 0,
  voided: { count: 0, total: 0 },
  refunded: { count: 0, total: 0 },
  bookingFees: { ADVANCE: 0, CHARGE: 0, total: 0 },
};

function setup(ui: ReactElement, data: FinanceSummary, status = 200) {
  const urls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/branches')) return new Response(JSON.stringify({ data: [] }), { status: 200 });
      urls.push(url);
      const body = status === 200 ? { data } : { error: { code: 'INTERNAL', message: 'x' } };
      return new Response(JSON.stringify(body), { status });
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
  return urls;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('FinanceView', () => {
  it('shows the figures, and a payment table that adds up to gross sales', async () => {
    setup(<FinanceView />, summary);
    const payments = await screen.findByRole('table', { name: 'Money taken per payment method' });
    expect(within(payments).getByRole('row', { name: /Cash 75% ৳600.00/ })).toBeInTheDocument();
    expect(within(payments).getByRole('row', { name: /Card <1% ৳5.00/ })).toBeInTheDocument();
    expect(within(payments).getByRole('row', { name: 'Booking advances used on bills ৳200.00' })).toBeInTheDocument();
    expect(within(payments).getByRole('row', { name: 'Gross paid sales ৳1,000.00' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Voided and refunded' })).toHaveTextContent('Voided1 order৳45.00 Refunded2 orders৳90.00');
    expect(screen.getByRole('region', { name: 'Booking fees collected' })).toHaveTextContent('Total৳150.00');
    expect(screen.getByRole('row', { name: /Old town.*Archived 0 ৳0\.00/ })).toBeInTheDocument();
  });

  it('the bar has one labelled block per method that took money', async () => {
    setup(<FinanceView />, summary);
    const bar = await screen.findByRole('list', { name: 'Share of money taken per method' });
    expect(within(bar).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))).toEqual([
      'Cash: ৳600.00, 75%',
      'bKash: ৳195.00, 24%',
      'Card: ৳5.00, <1%',
    ]);
  });

  it('starts on the server’s today, then asks for the chosen period and date', async () => {
    const urls = setup(<FinanceView />, summary);
    await waitFor(() => expect(screen.getByLabelText('Date')).toHaveValue('2026-12-22'));
    expect(urls[0]).toMatch(/\/finance\/summary\?branchId=all&period=day$/);
    fireEvent.click(screen.getByRole('radio', { name: 'Week' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    await waitFor(() => expect(urls.at(-1)).toMatch(/period=week&date=2026-12-15$/));
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    await waitFor(() => expect(screen.getByLabelText('Date')).toHaveValue('2026-12-22'));
  });

  it('empty and error states', async () => {
    setup(<FinanceView />, quiet);
    expect(await screen.findByText('No sales in this period')).toBeInTheDocument();
    cleanup();
    setup(<FinanceView />, quiet, 500);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the finance figures.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('OverviewView', () => {
  it('asks for today at all branches and links to Finance', async () => {
    const urls = setup(<OverviewView />, summary);
    expect(await screen.findByText('Today, 22 Dec 2026, at all branches.')).toBeInTheDocument();
    expect(urls[0]).toMatch(/branchId=all&period=day$/);
    expect(screen.getByRole('button', { name: /Open finance/ })).toHaveAttribute('href', '/admin/finance');
  });
});
