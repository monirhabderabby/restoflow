import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminTablesView, CounterTablesView } from './tables-view';

const branch = {
  id: 'b1',
  name: 'Gulshan',
  address: 'x',
  phone: null,
  receiptPrefix: 'GUL',
  status: 'ACTIVE',
  archivedAt: null,
  createdAt: '2026-12-15T00:00:00Z',
  staffCount: 0,
};
const archived = { ...branch, id: 'b2', name: 'Uttara', receiptPrefix: 'UTT', status: 'ARCHIVED' };
const base = { createdAt: '2026-12-22T00:00:00Z', updatedAt: '2026-12-22T00:00:00Z' };
const t1 = { ...base, id: 't1', branchId: 'b1', code: 'T1', capacity: 4, isActive: true };
const t2 = { ...base, id: 't2', branchId: 'b1', code: 'T2', capacity: 2, isActive: false };

type Route = { status: number; body: unknown };
function mockApi(handler: (url: string, init?: RequestInit) => Route) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const r = handler(url, init);
    return new Response(JSON.stringify(r.body), { status: r.status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
function renderWith(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('AdminTablesView', () => {
  it('lists the first active branch tables, dimming inactive ones with a label', async () => {
    const fetchMock = mockApi((url) =>
      url.includes('/branches?') ? { status: 200, body: { data: [archived, branch] } } : { status: 200, body: { data: [t1, t2] } },
    );
    renderWith(<AdminTablesView />);
    expect(await screen.findByText('T1')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('/branches/b1/tables'))).toBe(true);
    const inactive = screen.getByText('T2').closest('li');
    expect(inactive).toHaveClass('opacity-60');
    expect(within(inactive as HTMLElement).getByText('Inactive')).toBeInTheDocument();
  });

  it('on an archived branch "New table" is disabled with the reason shown', async () => {
    mockApi((url) =>
      url.includes('/branches?') ? { status: 200, body: { data: [archived, branch] } } : { status: 200, body: { data: [] } },
    );
    renderWith(<AdminTablesView initialBranchId="b2" />);
    expect(await screen.findByRole('note')).toHaveTextContent('archived');
    expect(screen.getByRole('button', { name: /new table/i })).toBeDisabled();
  });

  it('asks for a branch first when there is none', async () => {
    mockApi(() => ({ status: 200, body: { data: [] } }));
    renderWith(<AdminTablesView />);
    expect(await screen.findByText('Add a branch first')).toBeInTheDocument();
  });

  it('create upper-cases the code and maps a duplicate-code 409 onto the field', async () => {
    const fetchMock = mockApi((url, init) =>
      init?.method === 'POST'
        ? {
            status: 409,
            body: { error: { code: 'CONFLICT', message: 'dup', details: [{ path: 'code', message: 'This branch already has a table with this code' }] } },
          }
        : url.includes('/branches?')
          ? { status: 200, body: { data: [branch] } }
          : { status: 200, body: { data: [t1] } },
    );
    renderWith(<AdminTablesView />);
    await screen.findByText('T1');
    fireEvent.click(screen.getByRole('button', { name: /new table/i }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.change(within(sheet).getByLabelText('Table code'), { target: { value: 't1' } });
    fireEvent.change(within(sheet).getByLabelText('Seats'), { target: { value: '6' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Add table' }));
    expect(await within(sheet).findByText('This branch already has a table with this code')).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST');
    expect(String(post?.[0])).toMatch(/\/branches\/b1\/tables$/);
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ code: 'T1', capacity: 6 });
  });
});

describe('CounterTablesView', () => {
  it("uses the signed-in counter's own branch", async () => {
    const fetchMock = mockApi((url) =>
      url.endsWith('/auth/me')
        ? {
            status: 200,
            body: { data: { user: { id: 'u', role: 'COUNTER', email: 'c@x', tenantId: 'tn', branchId: 'b1', name: 'Rina' } } },
          }
        : { status: 200, body: { data: [t1] } },
    );
    renderWith(<CounterTablesView />);
    expect(await screen.findByText('T1')).toBeInTheDocument();
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('/branches/b1/tables'))).toBe(true));
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/branches?'))).toBe(false);
  });
});
