import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { businessDate, toIso } from '../time';
import { BookingsView } from './bookings-view';

const me = { user: { id: 'u1', role: 'COUNTER', email: 'c@x.test', tenantId: 't1', branchId: 'b1', name: 'Rina' } };
const active = { id: 'b1', name: 'Gulshan', status: 'ACTIVE' };
const tables = [
  { id: 't1', branchId: 'b1', code: 'T1', capacity: 4, isActive: true, createdAt: '', updatedAt: '' },
  { id: 't2', branchId: 'b1', code: 'T2', capacity: 2, isActive: true, createdAt: '', updatedAt: '' },
];
const today = businessDate(new Date(), 4);
const booking = {
  id: 'bk1',
  branchId: 'b1',
  tableId: 't1',
  tableCode: 'T1',
  customerName: 'Karim',
  customerPhone: '01711-000000',
  partySize: 4,
  startAt: toIso(today, '19:00'),
  endAt: toIso(today, '20:30'),
  status: 'BOOKED',
  fee: { type: 'ADVANCE', amount: 50000, collectedAt: toIso(today, '10:00'), returnedAt: null, refund: { returned: 40000, kept: 10000 } },
  notes: null,
  createdById: 'u1',
  seatedAt: null,
  completedAt: null,
  cancelledAt: null,
  cancelReason: null,
  advanceAppliedTo: null,
  createdAt: toIso(today, '10:00'),
};

type Reply = { status: number; body: unknown };
function mockApi(opts: { branch?: unknown; tables?: unknown[]; bookings?: unknown[]; post?: (url: string, body: unknown) => Reply }) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    let r: Reply;
    if (init?.method === 'POST' || init?.method === 'PATCH') {
      r = opts.post?.(url, JSON.parse(String(init.body ?? '{}'))) ?? { status: 200, body: { data: booking } };
    } else if (url.endsWith('/auth/me')) r = { status: 200, body: { data: me } };
    else if (url.endsWith('/tenant/settings')) r = { status: 200, body: { data: { cutoffHour: 4 } } };
    else if (url.includes('/bookings')) r = { status: 200, body: { data: opts.bookings ?? [booking] } };
    else if (url.endsWith('/tables')) r = { status: 200, body: { data: opts.tables ?? tables } };
    else r = { status: 200, body: { data: opts.branch ?? active } };
    return new Response(JSON.stringify(r.body), { status: r.status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderView() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <BookingsView />
    </QueryClientProvider>,
  );
}

function choose(option: HTMLElement) {
  fireEvent.pointerDown(option, { pointerType: 'mouse', button: 0 });
  fireEvent.mouseDown(option, { button: 0 });
  fireEvent.pointerUp(option, { pointerType: 'mouse', button: 0 });
  fireEvent.mouseUp(option, { button: 0 });
  fireEvent.click(option, { button: 0 });
}

const posts = (m: ReturnType<typeof mockApi>) =>
  m.mock.calls.filter(([, i]) => i?.method === 'POST' || i?.method === 'PATCH') as [string, RequestInit][];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('BookingsView', () => {
  it('shows tables as timeline rows with the booking block, and the day list', async () => {
    mockApi({});
    renderView();
    expect(await screen.findByRole('button', { name: 'T1, 7:00 pm – 8:30 pm, Karim, Booked' })).toBeInTheDocument();
    const timeline = screen.getByRole('region', { name: 'Table timeline' });
    expect(within(timeline).getByText('T2')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '1 booking' })).toBeInTheDocument();
    expect(screen.getByText('Advance')).toBeInTheDocument();
  });

  it('opening a booking offers Seat; seating posts to /seat', async () => {
    const m = mockApi({});
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /^T1, 7:00 pm – 8:30 pm, Karim/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Karim')).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Seat guests' }));
    await waitFor(() => expect(posts(m).some(([u]) => u.endsWith('/bookings/bk1/seat'))).toBe(true));
  });

  it('cancel needs a reason of 3+ characters, then posts it', async () => {
    const m = mockApi({});
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /^T1, 7:00 pm – 8:30 pm, Karim/ }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel booking' }));
    const dialog = await screen.findByRole('dialog', { name: 'Cancel this booking?' });
    expect(dialog).toHaveTextContent('Hand back ৳400.00 to the guest. The restaurant keeps ৳100.00 (20%) of the ৳500.00 advance.');
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: ' x ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel booking' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('at least 3 characters');
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: 'Guest called' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel booking' }));
    await waitFor(() => {
      const call = posts(m).find(([u]) => u.endsWith('/bookings/bk1/cancel'));
      expect(call && JSON.parse(String(call[1].body))).toEqual({ reason: 'Guest called' });
    });
  });

  it('a 409 overlap is shown inline under the start time, with the window taken', async () => {
    const message = 'Table T1 is booked 22 Dec, 7:00 pm – 8:30 pm';
    const m = mockApi({
      post: () => ({ status: 409, body: { error: { code: 'BOOKING_CONFLICT', message, details: [{ path: 'startAt', message }] } } }),
    });
    renderView();
    const add = await screen.findByRole('button', { name: 'New booking' });
    await waitFor(() => expect(add).toBeEnabled());
    fireEvent.click(add);
    const sheet = await screen.findByRole('dialog');
    fireEvent.click(within(sheet).getByRole('combobox'));
    choose(await screen.findByRole('option', { name: 'T1 · 4 seats' }));
    fireEvent.change(within(sheet).getByLabelText('Start'), { target: { value: '19:30' } });
    fireEvent.change(within(sheet).getByLabelText('Guest name'), { target: { value: 'Nadia' } });
    fireEvent.change(within(sheet).getByLabelText('Phone'), { target: { value: '01811-222333' } });
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Advance' }));
    fireEvent.change(within(sheet).getByLabelText('Amount in taka'), { target: { value: '300' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save booking' }));
    expect(await within(sheet).findByText(message)).toBeInTheDocument();
    expect(within(sheet).getByText('Pick another time or another table.')).toBeInTheDocument();
    const [url, init] = posts(m)[0] ?? ['', {}];
    expect(url).toMatch(/\/branches\/b1\/bookings$/);
    expect(JSON.parse(String(init.body))).toEqual({
      tableId: 't1',
      customerName: 'Nadia',
      customerPhone: '01811-222333',
      startAt: toIso(today, '19:30'),
      fee: { type: 'ADVANCE', amount: 30000 },
    });
  });

  it('archived branch: banner and no new bookings', async () => {
    mockApi({ branch: { ...active, status: 'ARCHIVED' } });
    renderView();
    expect(await screen.findByRole('alert')).toHaveTextContent('archived');
    expect(screen.getByRole('button', { name: 'New booking' })).toBeDisabled();
  });

  it('no tables yet → empty state pointing to Tables', async () => {
    mockApi({ tables: [], bookings: [] });
    renderView();
    expect(await screen.findByText('No tables yet')).toBeInTheDocument();
  });
});
