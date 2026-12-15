import { z } from 'zod';

const schema = z.object({
  NEXT_PUBLIC_TENANT_ID: z
    .string()
    .regex(/^[a-f0-9]{24}$/i, 'must be the 24-character tenant id from Super Admin'),
  NEXT_PUBLIC_APP_DOMAIN: z.string().min(1),
  NEXT_PUBLIC_API_URL: z.url(),
});

export type Env = z.infer<typeof schema>;

/** Next inlines NEXT_PUBLIC_* only for literal `process.env.NAME` reads, so each is spelled out. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid restaurant-web environment: ${msg}`);
  }
  return parsed.data;
}

export const env: Env = parseEnv({
  NEXT_PUBLIC_TENANT_ID: process.env.NEXT_PUBLIC_TENANT_ID,
  NEXT_PUBLIC_APP_DOMAIN: process.env.NEXT_PUBLIC_APP_DOMAIN,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
});
