import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MenuView } from './menu-view';

const base = { createdAt: '2026-12-22T00:00:00Z', updatedAt: '2026-12-22T00:00:00Z' };
const borhani = { ...base, id: 'm1', name: 'Borhani', category: 'Drinks', basePrice: 8000, isActive: true };
const kacchi = { ...base, id: 'm2', name: 'Kacchi Biryani', category: 'Rice', basePrice: 45050, isActive: true };
const firni = { ...base, id: 'm3', name: 'Firni', category: 'Desserts', basePrice: 12000, isActive: false };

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
      <MenuView />
    </QueryClientProvider>,
  );
}
const patchCalls = (f: ReturnType<typeof mockApi>) => f.mock.calls.filter(([, i]) => i?.method === 'PATCH');
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('MenuView', () => {
  it('groups items by category with taka prices and marks hidden items', async () => {
    mockApi(() => ({ status: 200, body: { data: [firni, borhani, kacchi] } }));
    renderView();
    const rice = await screen.findByRole('region', { name: /Rice/ });
    expect(within(rice).getByText('Kacchi Biryani')).toBeInTheDocument();
    expect(within(rice).getByText('৳450.50')).toBeInTheDocument();
    const desserts = screen.getByRole('region', { name: /Desserts/ });
    expect(within(desserts).getByText('Hidden from POS')).toBeInTheDocument();
    expect(within(desserts).getByRole('switch', { name: 'Sell Firni on the POS' })).not.toBeChecked();
  });

  it('search filters by name or category', async () => {
    mockApi(() => ({ status: 200, body: { data: [borhani, kacchi] } }));
    renderView();
    await screen.findByText('Borhani');
    fireEvent.change(screen.getByLabelText('Search menu'), { target: { value: 'kacc' } });
    expect(screen.queryByText('Borhani')).not.toBeInTheDocument();
    expect(screen.getByText('Kacchi Biryani')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search menu'), { target: { value: 'nothing' } });
    expect(screen.getByText('No items match your search')).toBeInTheDocument();
  });

  it('shows the empty state with a primary action', async () => {
    mockApi(() => ({ status: 200, body: { data: [] } }));
    renderView();
    expect(await screen.findByText('No menu items yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add your first dish/i })).toBeInTheDocument();
  });

  it('shows a retry card on load failure', async () => {
    mockApi(() => ({ status: 500, body: { error: { code: 'INTERNAL', message: 'x' } } }));
    renderView();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the menu');
  });

  it('switching off is optimistic and PATCHes isActive', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        await gate;
        return new Response(JSON.stringify({ data: { ...borhani, isActive: false } }), { status: 200 });
      }
      return new Response(JSON.stringify({ data: [borhani] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    renderView();
    const sw = await screen.findByRole('switch', { name: 'Sell Borhani on the POS' });
    fireEvent.click(sw);
    // Badge shows before the server answers.
    expect(await screen.findByText('Hidden from POS')).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls.find(([, i]) => i?.method === 'PATCH') ?? [];
    expect(String(url)).toMatch(/\/menu-items\/m1$/);
    expect(JSON.parse(String(init?.body))).toEqual({ isActive: false });
    release();
  });

  it('rolls the switch back when the server refuses', async () => {
    const fetchMock = mockApi((_u, init) =>
      init?.method === 'PATCH'
        ? { status: 403, body: { error: { code: 'FORBIDDEN', message: 'no' } } }
        : { status: 200, body: { data: [borhani] } },
    );
    renderView();
    fireEvent.click(await screen.findByRole('switch', { name: 'Sell Borhani on the POS' }));
    await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(1));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Sell Borhani on the POS' })).toBeChecked());
    expect(screen.queryByText('Hidden from POS')).not.toBeInTheDocument();
  });

  it('new item sends the price in poisha and maps a 409 onto the name', async () => {
    const fetchMock = mockApi((url, init) =>
      init?.method === 'POST'
        ? {
            status: 409,
            body: { error: { code: 'CONFLICT', message: 'dup', details: [{ path: 'name', message: 'Already on the menu in Drinks' }] } },
          }
        : url.endsWith('/categories')
          ? { status: 200, body: { data: ['Drinks'] } }
          : { status: 200, body: { data: [borhani] } },
    );
    renderView();
    await screen.findByText('Borhani');
    fireEvent.click(screen.getByRole('button', { name: /new item/i }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.change(within(sheet).getByLabelText('Item name'), { target: { value: 'Borhani' } });
    fireEvent.change(within(sheet).getByLabelText('Category'), { target: { value: 'Drinks' } });
    fireEvent.change(within(sheet).getByLabelText('Price (৳)'), { target: { value: '80.10' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Add item' }));
    expect(await within(sheet).findByText('Already on the menu in Drinks')).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST');
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ name: 'Borhani', category: 'Drinks', basePrice: 8010 });
  });

  it('rejects a price with 3 decimals before calling the API', async () => {
    const fetchMock = mockApi(() => ({ status: 200, body: { data: [borhani] } }));
    renderView();
    await screen.findByText('Borhani');
    fireEvent.click(screen.getByRole('button', { name: /new item/i }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.change(within(sheet).getByLabelText('Item name'), { target: { value: 'Tea' } });
    fireEvent.change(within(sheet).getByLabelText('Category'), { target: { value: 'Drinks' } });
    fireEvent.change(within(sheet).getByLabelText('Price (৳)'), { target: { value: '10.555' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Add item' }));
    expect(await within(sheet).findByText(/Enter a price in taka/)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(false);
  });
});
