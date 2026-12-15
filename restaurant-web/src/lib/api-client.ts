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

/** Typed fetch wrapper: cookie auth + X-Tenant-Id, error envelope -> ApiError. Success envelope `{data}` is unwrapped. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${env.NEXT_PUBLIC_API_URL}/api/v1${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Tenant-Id': env.NEXT_PUBLIC_TENANT_ID,
      ...init.headers,
    },
  });
  const body = (await res.json().catch(() => null)) as {
    data?: T;
    error?: { code: string; message: string; details?: ApiErrorDetail[] };
  } | null;
  if (!res.ok || !body || body.error) {
    throw new ApiError(
      res.status,
      body?.error?.code ?? 'INTERNAL',
      body?.error?.message ?? 'Request failed',
      body?.error?.details,
    );
  }
  return body.data as T;
}
