import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
let pathname = '/admin';
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }), usePathname: () => pathname }));
vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));

import { SessionGate } from './session-gate';

function mockMe(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));
}
const user = (role: string) => ({ data: { user: { id: '1', role, email: 'a@b.c', tenantId: 't', branchId: null, name: null } } });

function renderGate() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <SessionGate>{(u) => <p>welcome {u.role}</p>}</SessionGate>
    </QueryClientProvider>,
  );
}

beforeEach(() => replace.mockClear());
afterEach(() => vi.unstubAllGlobals());

describe('SessionGate', () => {
  it('renders children for the matching role', async () => {
    mockMe(200, user('ADMIN'));
    renderGate();
    expect(await screen.findByText('welcome ADMIN')).toBeInTheDocument();
  });
  it('shows the 403 page for a wrong-role area', async () => {
    pathname = '/admin';
    mockMe(200, user('COUNTER'));
    renderGate();
    expect(await screen.findByRole('heading', { name: /403/ })).toBeInTheDocument();
  });
  it('redirects to /login on 401', async () => {
    mockMe(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } });
    renderGate();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
  });
  it('treats a tenant-mismatch 403 as signed out', async () => {
    mockMe(403, { error: { code: 'FORBIDDEN', message: 'Tenant mismatch' } });
    renderGate();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
  });
  it('shows a retry card on server errors instead of redirecting', async () => {
    mockMe(500, { error: { code: 'INTERNAL', message: 'boom' } });
    renderGate();
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
