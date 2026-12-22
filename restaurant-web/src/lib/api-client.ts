import { env } from '@/lib/env';

export type ApiErrorDetail = { path: string; message: string };

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export type PageMeta = { page: number; pageSize: number; total: number };
export type Page<T> = { data: T; meta: PageMeta };

type Envelope<T> = {
  data?: T;
  meta?: PageMeta;
  error?: { code: string; message: string; details?: ApiErrorDetail[] };
};

/** Cookie auth + X-Tenant-Id; the error envelope becomes an ApiError. */
async function request<T>(path: string, init: RequestInit): Promise<Envelope<T>> {
  const res = await fetch(`${env.NEXT_PUBLIC_API_URL}/api/v1${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Tenant-Id': env.NEXT_PUBLIC_TENANT_ID,
      ...init.headers,
    },
  });
  const body = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !body || body.error) {
    throw new ApiError(
      res.status,
      body?.error?.code ?? 'INTERNAL',
      body?.error?.message ?? 'Request failed',
      body?.error?.details,
    );
  }
  return body;
}

/** Typed fetch wrapper; the success envelope `{data}` is unwrapped. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  return (await request<T>(path, init)).data as T;
}

/** For paged lists: keeps `meta` next to `data`. */
export async function apiPage<T>(path: string, init: RequestInit = {}): Promise<Page<T>> {
  const body = await request<T>(path, init);
  return { data: body.data as T, meta: body.meta ?? { page: 1, pageSize: 0, total: 0 } };
}
