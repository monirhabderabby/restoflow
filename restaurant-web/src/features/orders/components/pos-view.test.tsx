import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PosView } from './pos-view';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

const me = { user: { id: 'u1', role: 'COUNTER', email: 'c@x.test', tenantId: 't1', branchId: 'b1', name: 'Rina' } };
const branch = { id: 'b1', name: 'Gulshan', status: 'ACTIVE' };
const base = { createdAt: '', updatedAt: '', isActive: true };
const kacchi = { ...base, id: 'k', name: 'Kacchi', category: 'Rice', basePrice: 45000 };
const borhani = { ...base, id: 'b', name: 'Borhani', category: 'Drinks', basePrice: 8050 };

type Handler = (url: string, init?: RequestInit) => { status: number; body: unknown } | Promise<{ status: number; body: unknown }>;
function mockApi(handler: Handler) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const r = await handler(url, init);
    return new Response(JSON.stringify(r.body), { status: r.status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
const read = (url: string, menu: unknown[] = [kacchi, borhani], b: unknown = branch, bookings: unknown[] = []) => {
  const data = url.endsWith('/auth/me')
    ? me
    : url.endsWith('/tenant/settings')
      ? { cutoffHour: 4 }
      : url.includes('/bookings')
        ? bookings
        : url.includes('/branches/')
          ? b
          : menu;
  return { status: 200, body: { data } };
};

/** A seated booking at T4 with an unused ৳200 advance (Q-001). */
const seated = {
  id: 'bk1',
  branchId: 'b1',
  tableId: 't4',
  tableCode: 'T4',
  customerName: 'Karim',
  customerPhone: '01711-000000',
  partySize: 4,
  startAt: '2026-12-22T13:00:00Z',
  endAt: '2026-12-22T14:30:00Z',
  status: 'SEATED',
  fee: { type: 'ADVANCE', amount: 20000, collectedAt: '2026-12-22T10:00:00Z', returnedAt: null, refund: { returned: 16000, kept: 4000 } },
  notes: null,
  createdById: 'u1',
  seatedAt: '2026-12-22T13:05:00Z',
  completedAt: null,
  cancelledAt: null,
  cancelReason: null,
  advanceAppliedTo: null,
  createdAt: '2026-12-22T10:00:00Z',
};

function renderPos() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <PosView />
    </QueryClientProvider>,
  );
}
const cart = () => screen.getByRole('complementary', { name: 'Cart' });

/** Base UI Select items react to the full pointer sequence, not a bare click (jsdom). */
function choose(option: HTMLElement) {
  fireEvent.pointerDown(option, { pointerType: 'mouse', button: 0 });
  fireEvent.mouseDown(option, { button: 0 });
  fireEvent.pointerUp(option, { pointerType: 'mouse', button: 0 });
  fireEvent.mouseUp(option, { button: 0 });
  fireEvent.click(option, { button: 0 });
}

beforeEach(() => window.sessionStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockReset();
});

describe('PosView', () => {
  it('only shows menu items from the API; categories filter; taps build the cart', async () => {
    mockApi((url) => read(url));
    renderPos();
    fireEvent.click(await screen.findByRole('button', { name: 'Add Kacchi, ৳450.00' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Kacchi, ৳450.00' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Borhani, ৳80.50' }));
    expect(within(cart()).getByRole('button', { name: 'Charge ৳980.50' })).toBeEnabled();
    fireEvent.click(screen.getByRole('radio', { name: 'Drinks' }));
    expect(screen.queryByRole('button', { name: /Add Kacchi/ })).not.toBeInTheDocument();
    // Cart survives a refresh (sessionStorage).
    expect(JSON.parse(window.sessionStorage.getItem('rf_cart_b1') ?? '{}').lines).toHaveLength(2);
  });

  it('acceptance: CASH + BKASH split, phone empty, double-tap Confirm sends one order with an Idempotency-Key', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const fetchMock = mockApi(async (url, init) => {
      if (init?.method === 'POST') {
        await gate;
        return { status: 201, body: { data: { id: 'o1' } } };
      }
      return read(url);
    });
    renderPos();
    fireEvent.click(await screen.findByRole('button', { name: 'Add Kacchi, ৳450.00' }));
    fireEvent.click(within(cart()).getByRole('button', { name: 'Charge ৳450.00' }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.change(within(sheet).getByLabelText('Cash amount in taka'), { target: { value: '200' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Fill remaining with bKash' }));
    const confirm = within(sheet).getByRole('button', { name: /^Confirm/ });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    release();
    await waitFor(() => expect(push).toHaveBeenCalledWith('/counter/orders/o1?sold=1'));
    const posts = fetchMock.mock.calls.filter(([, i]) => i?.method === 'POST');
    expect(posts).toHaveLength(1);
    const [url, init] = posts[0] as [string, RequestInit];
    expect(url).toMatch(/\/branches\/b1\/orders$/);
    expect(new Headers(init.headers).get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(JSON.parse(String(init.body))).toEqual({
      items: [{ menuItemId: 'k', quantity: 1 }],
      payments: [
        { method: 'CASH', amount: 20000 },
        { method: 'BKASH', amount: 25000 },
      ],
    });
    expect(window.sessionStorage.getItem('rf_cart_b1')).toBeNull();
  });

  it('a network failure keeps the sheet open and the retry reuses the same key', async () => {
    let calls = 0;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        calls += 1;
        if (calls === 1) throw new TypeError('Failed to fetch');
        return new Response(JSON.stringify({ data: { id: 'o9' } }), { status: 200 });
      }
      const r = read(url);
      return new Response(JSON.stringify(r.body), { status: r.status });
    });
    vi.stubGlobal('fetch', fetchMock);
    renderPos();
    fireEvent.click(await screen.findByRole('button', { name: 'Add Borhani, ৳80.50' }));
    fireEvent.click(within(cart()).getByRole('button', { name: 'Charge ৳80.50' }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Fill remaining with Cash' }));
    fireEvent.click(within(sheet).getByRole('button', { name: /^Confirm/ }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent("Couldn't reach the server");
    fireEvent.click(within(sheet).getByRole('button', { name: /^Confirm/ }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/counter/orders/o9?sold=1'));
    const keys = fetchMock.mock.calls
      .filter(([, i]) => i?.method === 'POST')
      .map(([, i]) => new Headers((i as RequestInit).headers).get('Idempotency-Key'));
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('ITEM_INACTIVE: menu refreshes and the line is flagged; Charge stays off until removed', async () => {
    let menu = [kacchi, borhani];
    mockApi((url, init) =>
      init?.method === 'POST'
        ? { status: 422, body: { error: { code: 'ITEM_INACTIVE', message: 'no', details: [{ path: 'items', message: 'Borhani is switched off' }] } } }
        : read(url, menu),
    );
    renderPos();
    fireEvent.click(await screen.findByRole('button', { name: 'Add Borhani, ৳80.50' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Kacchi, ৳450.00' }));
    menu = [kacchi];
    fireEvent.click(within(cart()).getByRole('button', { name: 'Charge ৳530.50' }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Fill remaining with Cash' }));
    fireEvent.click(within(sheet).getByRole('button', { name: /^Confirm/ }));
    expect(await within(cart()).findByText('No longer on sale')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Borhani/ })).not.toBeInTheDocument();
    expect(within(cart()).getByRole('button', { name: /^Charge/ })).toBeDisabled();
    fireEvent.click(within(cart()).getByRole('button', { name: 'Remove Borhani' }));
    expect(within(cart()).getByRole('button', { name: 'Charge ৳450.00' })).toBeEnabled();
  });

  it('archived branch: blocking banner and no selling', async () => {
    mockApi((url) => read(url, [kacchi], { ...branch, status: 'ARCHIVED' }));
    renderPos();
    expect(await screen.findByRole('alert')).toHaveTextContent('Gulshan is archived');
    expect(screen.getByRole('button', { name: 'Add Kacchi, ৳450.00' })).toBeDisabled();
  });

  it('advance from a seated booking comes off the bill; the order carries bookingId', async () => {
    const fetchMock = mockApi((url, init) =>
      init?.method === 'POST' ? { status: 201, body: { data: { id: 'o2' } } } : read(url, undefined, undefined, [seated]),
    );
    renderPos();
    fireEvent.click(await screen.findByRole('button', { name: 'Add Kacchi, ৳450.00' }));
    fireEvent.click(await within(cart()).findByRole('combobox', { name: 'Advance from booking' }));
    choose(await screen.findByRole('option', { name: 'T4 · Karim · ৳200.00' }));
    expect(within(cart()).getByText('To pay')).toBeInTheDocument();
    fireEvent.click(within(cart()).getByRole('button', { name: 'Charge ৳250.00' }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Fill remaining with Cash' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Confirm ৳250.00' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/counter/orders/o2?sold=1'));
    const post = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST') as [string, RequestInit];
    expect(JSON.parse(String(post[1].body))).toEqual({
      items: [{ menuItemId: 'k', quantity: 1 }],
      payments: [{ method: 'CASH', amount: 25000 }],
      bookingId: 'bk1',
    });
  });

  it('an advance larger than the bill: nothing to collect, confirm sends no payments', async () => {
    const big = { ...seated, fee: { ...seated.fee, amount: 100000 } };
    const fetchMock = mockApi((url, init) =>
      init?.method === 'POST' ? { status: 201, body: { data: { id: 'o3' } } } : read(url, undefined, undefined, [big]),
    );
    renderPos();
    fireEvent.click(await screen.findByRole('button', { name: 'Add Borhani, ৳80.50' }));
    fireEvent.click(await within(cart()).findByRole('combobox', { name: 'Advance from booking' }));
    choose(await screen.findByRole('option', { name: 'T4 · Karim · ৳1,000.00' }));
    fireEvent.click(within(cart()).getByRole('button', { name: 'Charge ৳0.00' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(/covers the whole bill/)).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Confirm ৳0.00' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/counter/orders/o3?sold=1'));
    const post = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST') as [string, RequestInit];
    expect(JSON.parse(String(post[1].body))).toMatchObject({ payments: [], bookingId: 'bk1' });
  });
});
