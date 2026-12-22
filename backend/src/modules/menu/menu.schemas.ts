import { z } from 'zod';

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

/** ৳1,000,000.00 — far above any dish, low enough to catch a mistyped extra zero or two. */
export const MAX_PRICE_POISHA = 100_000_000;

// Integer poisha only: 120.5 or "12050" are rejected, so floats never reach money math.
const basePrice = z
  .number()
  .int('Price must be a whole number of poisha')
  .min(0, 'Price cannot be negative')
  .max(MAX_PRICE_POISHA, 'Price is too high');

export const listMenuQuery = z
  .object({
    category: trimmed(1, 40).optional(),
    active: z.enum(['true', 'false']).optional(),
  })
  .strict();

export const categoriesQuery = z.object({}).strict();

export const createMenuItemSchema = z
  .object({
    name: trimmed(2, 80),
    category: trimmed(1, 40),
    basePrice,
  })
  .strict();

export const updateMenuItemSchema = z
  .object({
    name: trimmed(2, 80).optional(),
    category: trimmed(1, 40).optional(),
    basePrice: basePrice.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

export type ListMenuQuery = z.infer<typeof listMenuQuery>;
export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;
export type UpdateMenuItemInput = z.infer<typeof updateMenuItemSchema>;
