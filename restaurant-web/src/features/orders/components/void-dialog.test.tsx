import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Order } from '../api';
import { VoidDialog } from './void-dialog';

const order = {
  id: 'o1',
  receiptNo: 'GUL-000007',
  total: 45000,
  advanceCredit: 0,
  status: 'PAID',
} as Order;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderDialog(extra: Partial<Order> = {}) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: { ...order, status: 'VOIDED' } }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  const onClose = vi.fn();
  const qc = new QueryClient();
  render(
    <QueryClientProvider client={qc}>
      <VoidDialog order={{ ...order, ...extra }} onClose={onClose} />
    </QueryClientProvider>,
  );
  return { fetchMock, onClose };
}

describe('VoidDialog', () => {
  it('requires a reason of at least 3 characters (after trimming) before calling the API', async () => {
    const { fetchMock, onClose } = renderDialog();
    expect(screen.getByRole('dialog')).toHaveTextContent('GUL-000007 · ৳450.00');
    fireEvent.click(screen.getByRole('button', { name: 'Void sale' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('at least 3 characters');
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: '  ab  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Void sale' }));
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: '  Wrong table  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Void sale' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/orders\/o1\/void$/);
    expect(JSON.parse(String(init.body))).toEqual({ reason: 'Wrong table' });
  });

  it('says when a booking advance is freed by the void', () => {
    renderDialog();
    expect(screen.getByRole('dialog')).not.toHaveTextContent('booking advance');
    cleanup();
    renderDialog({ advanceCredit: 20000 });
    expect(screen.getByRole('dialog')).toHaveTextContent('booking advance on this sale is freed');
  });
});
