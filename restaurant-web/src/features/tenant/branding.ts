import { cacheLife } from 'next/cache';
import { env } from '@/lib/env';

export type Branding = {
  name: string;
  logoUrl: string;
  hqAddress: string;
  slogan: string | null;
};

/** Public tenant branding. Throws when the tenant is unknown/inactive or the API is down, so failures are never cached. */
export async function fetchBranding(): Promise<Branding> {
  'use cache';
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  const res = await fetch(`${process.env.API_URL || env.NEXT_PUBLIC_API_URL}/api/v1/tenants/${env.NEXT_PUBLIC_TENANT_ID}/branding`);
  if (!res.ok) throw new Error(`Branding unavailable (${res.status})`);
  const body = (await res.json()) as { data?: Branding };
  if (!body.data) throw new Error('Branding response malformed');
  return body.data;
}
