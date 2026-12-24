import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Order } from '../api';
import { OrdersView } from './orders-view';

const order = (receiptNo: string, status: Order['status']): Order => ({
  id: receiptNo,
  branchId: 'b1',
  receiptNo,
  receiptSeq: 1,
  status,
  customerPhone: null,
  items: [],
  payments: [{ method: 'CASH', amount: 45000 }],
  subtotal: 45000,
  total: 45000,
  advanceCredit: 0,
  bookingId: null,
  createdById: 'u1',
  createdByName: 'Rina',
  statusReason: null,
  statusChangedAt: null,
  statusChangedById: null,
  createdAt: '2026-12-22T10:00:00Z',
});

function renderView(mode: 'counter' | 'admin') {
  const data = [order('GUL-000002', 'PAID'), order('GUL-000001', 'REFUNDED')];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.includes('/orders/search')
        ? new Response(JSON.stringify({ data, meta: { page: 1, pageSize: 20, total: 2 } }), { status: 200 })
        : new Response(JSON.stringify({ data: [] }), { status: 200 }),
    ),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OrdersView mode={mode} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('OrdersView actions (Q-007)', () => {
  it('counter: Void on paid orders only, no Refund; older refunded orders stay listed', async () => {
    renderView('counter');
    expect(await screen.findByRole('button', { name: 'Void GUL-000002' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Void GUL-000001' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Refund/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open receipt GUL-000001' })).toBeInTheDocument();
  });

  it('admin: read-only', async () => {
    renderView('admin');
    expect(await screen.findByRole('link', { name: 'Open receipt GUL-000002' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Void|Refund/ })).not.toBeInTheDocument();
  });
});
