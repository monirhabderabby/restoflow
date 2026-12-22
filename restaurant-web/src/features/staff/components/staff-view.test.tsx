import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StaffView } from './staff-view';

vi.mock('@/lib/edgestore', () => ({
  useEdgeStore: () => ({ edgestore: { staffAvatars: { upload: vi.fn() } } }),
}));

const gulshan = { id: 'b1', name: 'Gulshan', address: 'a', phone: null, receiptPrefix: 'GUL', status: 'ACTIVE', archivedAt: null, createdAt: '2026-12-15T00:00:00Z', staffCount: 2 };
const banani = { ...gulshan, id: 'b2', name: 'Banani', receiptPrefix: 'BAN' };

const rahim = {
  id: 's1',
  type: 'COUNTER',
  name: 'Rahim Uddin',
  phone: '01711000000',
  homeAddress: null,
  designation: 'Cashier',
  notes: null,
  avatarUrl: null,
  isActive: true,
  branch: { id: 'b1', name: 'Gulshan', status: 'ACTIVE' },
  email: 'rahim@resto.test',
  canLogIn: true,
  createdAt: '2026-12-15T00:00:00Z',
  updatedAt: '2026-12-15T00:00:00Z',
};
const karim = { ...rahim, id: 's2', type: 'GENERAL', name: 'Karim Chef', designation: 'Chef', email: null, canLogIn: false, isActive: false, phone: null };

type Route = { status: number; body: unknown };
type Handler = (url: string, init?: RequestInit) => Route | undefined;

function mockApi(handler: Handler, opts: { branches?: unknown[]; staff?: unknown[] } = {}) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const r =
      handler(url, init) ??
      (url.includes('/branches')
        ? { status: 200, body: { data: opts.branches ?? [gulshan, banani] } }
        : { status: 200, body: { data: opts.staff ?? [rahim, karim], meta: { page: 1, pageSize: 20, total: (opts.staff ?? [1, 2]).length } } });
    return new Response(JSON.stringify(r.body), { status: r.status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
function renderView() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <StaffView />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('StaffView', () => {
  it('lists staff with type, login and inactive badges (labels, not colour only)', async () => {
    mockApi(() => undefined);
    renderView();
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Rahim Uddin')).toBeInTheDocument();
    expect(within(table).getByText('Counter · Can log in')).toBeInTheDocument();
    expect(within(table).getByText('General')).toBeInTheDocument();
    expect(within(table).getByText('Inactive')).toBeInTheDocument();
  });

  it('empty roster shows a primary action; no active branch asks for a branch first', async () => {
    mockApi(() => undefined, { staff: [] });
    renderView();
    expect(await screen.findByText('No staff yet')).toBeInTheDocument();
    cleanup();
    mockApi(() => undefined, { staff: [], branches: [{ ...gulshan, status: 'ARCHIVED' }] });
    renderView();
    expect(await screen.findByText('Add a branch first')).toBeInTheDocument();
  });

  it('shows a retry card on load failure', async () => {
    mockApi((url) => (url.includes('/staff') ? { status: 500, body: { error: { code: 'INTERNAL', message: 'x' } } } : undefined));
    renderView();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load staff');
  });

  it('create sheet: credentials only for Counter; posts them and maps a 409 email conflict', async () => {
    const fetchMock = mockApi((url, init) =>
      init?.method === 'POST' && url.endsWith('/staff')
        ? {
            status: 409,
            body: { error: { code: 'CONFLICT', message: 'taken', details: [{ path: 'credentials.email', message: 'This email is already in use' }] } },
          }
        : undefined,
    );
    renderView();
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: /new staff/i }));
    const sheet = await screen.findByRole('dialog');

    // Counter is the default type: login fields are shown.
    expect(within(sheet).getByLabelText('Email')).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('radio', { name: 'General' }));
    expect(within(sheet).queryByLabelText('Email')).not.toBeInTheDocument();
    expect(within(sheet).queryByLabelText('Password')).not.toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Counter' }));

    fireEvent.change(within(sheet).getByLabelText('Full name'), { target: { value: 'Salma Akter' } });
    fireEvent.change(within(sheet).getByLabelText('Email'), { target: { value: 'rahim@resto.test' } });
    fireEvent.change(within(sheet).getByLabelText('Password'), { target: { value: 'long-enough-1' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Add staff member' }));

    expect(await within(sheet).findByText('This email is already in use')).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([u, i]) => String(u).endsWith('/staff') && i?.method === 'POST');
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      type: 'COUNTER',
      branchId: 'b1',
      name: 'Salma Akter',
      credentials: { email: 'rahim@resto.test', password: 'long-enough-1' },
    });
  });

  it('detail drawer shows profile and transfer history', async () => {
    mockApi((url) =>
      url.endsWith('/staff/s1')
        ? {
            status: 200,
            body: {
              data: {
                ...rahim,
                transfers: [{ id: 't1', from: { id: 'b2', name: 'Banani' }, to: { id: 'b1', name: 'Gulshan' }, at: '2026-12-16T06:00:00Z' }],
              },
            },
          }
        : undefined,
    );
    renderView();
    const table = await screen.findByRole('table');
    fireEvent.click(within(table).getByRole('button', { name: 'View Rahim Uddin' }));
    const drawer = await screen.findByRole('dialog');
    await waitFor(() => expect(drawer).toHaveTextContent('Transfer history'));
    expect(drawer).toHaveTextContent('Banani → Gulshan');
    expect(drawer).toHaveTextContent('rahim@resto.test');
    expect(within(drawer).getByRole('button', { name: /reset password/i })).toBeInTheDocument();
  });
});
