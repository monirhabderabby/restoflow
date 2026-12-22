import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BranchesView } from './branches-view';

const gulshan = {
  id: 'b1',
  name: 'Gulshan',
  address: 'Gulshan 2',
  phone: null,
  receiptPrefix: 'GUL',
  status: 'ACTIVE',
  archivedAt: null,
  createdAt: '2026-12-15T00:00:00Z',
  staffCount: 3,
};
const banani = { ...gulshan, id: 'b2', name: 'Banani', receiptPrefix: 'BAN', status: 'ARCHIVED', archivedAt: '2026-12-15T01:00:00Z' };

type Route = { status: number; body: unknown };
function mockApi(handler: (url: string, init?: RequestInit) => Route) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const r = handler(url, init);
    return new Response(JSON.stringify(r.body), { status: r.status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
function renderView() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <BranchesView />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('BranchesView', () => {
  it('lists branches with status labels (not colour only)', async () => {
    mockApi(() => ({ status: 200, body: { data: [gulshan, banani] } }));
    renderView();
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Gulshan')).toBeInTheDocument();
    expect(within(table).getByText('Archived')).toBeInTheDocument();
    expect(within(table).getByText('Active')).toBeInTheDocument();
  });

  it('shows the active staff count, linking to the staff page filtered by branch', async () => {
    mockApi(() => ({ status: 200, body: { data: [gulshan] } }));
    renderView();
    const table = await screen.findByRole('table');
    const link = within(table).getByRole('link', { name: '3 active staff at Gulshan' });
    expect(link).toHaveAttribute('href', '/admin/staff?branchId=b1');
  });

  it('shows the empty state with a primary action', async () => {
    mockApi(() => ({ status: 200, body: { data: [] } }));
    renderView();
    expect(await screen.findByText('No branches yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add your first branch/i })).toBeInTheDocument();
  });

  it('shows a retry card on load failure', async () => {
    mockApi(() => ({ status: 500, body: { error: { code: 'INTERNAL', message: 'x' } } }));
    renderView();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load branches');
  });

  it('archive asks for confirmation, explains consequences, then calls the API', async () => {
    const fetchMock = mockApi((url, init) =>
      init?.method === 'POST'
        ? { status: 200, body: { data: { ...gulshan, status: 'ARCHIVED' } } }
        : { status: 200, body: { data: [gulshan] } },
    );
    renderView();
    const table = await screen.findByRole('table');
    fireEvent.click(within(table).getByRole('button', { name: 'Archive Gulshan' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('No new orders or bookings');
    expect(dialog).toHaveTextContent('stays in finance reports');
    expect(fetchMock.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive branch' }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([u, i]) => String(u).endsWith('/branches/b1/archive') && i?.method === 'POST')).toBe(true),
    );
  });

  it('create sheet maps a 409 prefix conflict onto the prefix field', async () => {
    mockApi((url, init) =>
      init?.method === 'POST'
        ? {
            status: 409,
            body: { error: { code: 'CONFLICT', message: 'taken', details: [{ path: 'receiptPrefix', message: 'Prefix already used' }] } },
          }
        : { status: 200, body: { data: [gulshan] } },
    );
    renderView();
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: /new branch/i }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.change(within(sheet).getByLabelText('Branch name'), { target: { value: 'Gulshan Two' } });
    expect(within(sheet).getByLabelText('Receipt prefix')).toHaveValue('GUL');
    fireEvent.change(within(sheet).getByLabelText('Address'), { target: { value: 'Road 90' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Create branch' }));
    expect(await within(sheet).findByText('Prefix already used')).toBeInTheDocument();
  });
});
