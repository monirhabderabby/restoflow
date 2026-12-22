import { initEdgeStore } from '@edgestore/server';
import { createEdgeStoreNextHandler } from '@edgestore/server/adapters/next/app';
import type { NextRequest } from 'next/server';
import { env } from '@/lib/env';

type Context = { role: string }; // '' = not authenticated (EdgeStore contexts can't hold null)

const API = process.env.API_URL ?? env.NEXT_PUBLIC_API_URL;

/**
 * Only an authenticated ADMIN of this deployment's tenant may upload. The caller's cookie is
 * checked against the API, which also enforces the tenant via X-Tenant-Id.
 */
async function createContext({ req }: { req: NextRequest }): Promise<Context> {
  const cookie = req.headers.get('cookie');
  if (!cookie) return { role: '' };
  try {
    const res = await fetch(`${API}/api/v1/auth/me`, {
      headers: { cookie, 'X-Tenant-Id': env.NEXT_PUBLIC_TENANT_ID },
      cache: 'no-store',
    });
    if (!res.ok) return { role: '' };
    const body = (await res.json()) as { data?: { user?: { role?: string } } };
    return { role: body.data?.user?.role ?? '' };
  } catch {
    return { role: '' };
  }
}

const es = initEdgeStore.context<Context>().create();

const edgeStoreRouter = es.router({
  staffAvatars: es
    .imageBucket({ maxSize: 1024 * 1024 })
    .beforeUpload(({ ctx }) => ctx.role === 'ADMIN')
    .beforeDelete(({ ctx }) => ctx.role === 'ADMIN'),
});

const handler = createEdgeStoreNextHandler({ router: edgeStoreRouter, createContext });

export { handler as GET, handler as POST };
export type EdgeStoreRouter = typeof edgeStoreRouter;
