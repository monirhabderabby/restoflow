import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Order } from '../api';
import { ReasonDialog } from './reason-dialog';

const order = {
  id: 'o1',
  receiptNo: 'GUL-000007',
  total: 45000,
  status: 'PAID',
} as Order;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderDialog(action: 'void' | 'refund', extra: Partial<Order> = {}) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: { ...order, status: 'VOIDED' } }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  const onClose = vi.fn();
  const qc = new QueryClient();
  render(
    <QueryClientProvider client={qc}>
      <ReasonDialog order={{ ...order, ...extra }} action={action} onClose={onClose} />
    </QueryClientProvider>,
  );
  return { fetchMock, onClose };
}

describe('ReasonDialog', () => {
  it('requires a reason of at least 3 characters (after trimming) before calling the API', async () => {
    const { fetchMock, onClose } = renderDialog('void');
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

  it('a sale that used a booking advance: refund says what to hand back and keep, void frees it (Q-006)', () => {
    const extra: Partial<Order> = {
      payments: [{ method: 'CASH', amount: 25000 }],
      advanceCredit: 20000,
      advanceRefund: { returned: 16000, kept: 4000 },
    };
    renderDialog('refund', extra);
    expect(screen.getByRole('dialog')).toHaveTextContent(
      'Hand back ৳410.00: ৳250.00 paid at the till plus ৳160.00 of the booking advance. The restaurant keeps ৳40.00 (20%)',
    );
    cleanup();
    renderDialog('void', extra);
    expect(screen.getByRole('dialog')).toHaveTextContent('booking advance on this sale is freed');
  });

  it('refund calls the refund endpoint', async () => {
    const { fetchMock } = renderDialog('refund');
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Cold food' } });
    fireEvent.click(screen.getByRole('button', { name: 'Refund sale' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toMatch(/\/orders\/o1\/refund$/);
  });
});
