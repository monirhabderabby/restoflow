import { z } from 'zod';
import { isEdgeStoreUrl } from '../../lib/urls.js';

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

export const createTenantSchema = z
  .object({
    name: trimmed(2, 80),
    hqAddress: trimmed(3, 300),
    subdomain: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/,
        'Use 3-40 lowercase letters, digits or hyphens',
      ),
    logoUrl: z
      .string()
      .trim()
      .refine(isEdgeStoreUrl, 'Logo must be an uploaded EdgeStore https URL'),
    slogan: z
      .string()
      .trim()
      .max(120)
      .optional()
      .transform((v) => (v ? v : undefined)),
  })
  .strict();

export const createAdminSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(10, 'At least 10 characters').max(100),
  })
  .strict();

export const updateTenantSchema = z.object({ isActive: z.boolean() }).strict();

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type CreateAdminInput = z.infer<typeof createAdminSchema>;
