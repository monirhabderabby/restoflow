import { z } from 'zod';

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s-]{5,19}$/, 'Enter a valid phone number');

export const branchStatusFilter = z.enum(['ACTIVE', 'ARCHIVED', 'ALL']);

export const listBranchesQuery = z.object({ status: branchStatusFilter.default('ALL') }).strict();

export const createBranchSchema = z
  .object({
    name: trimmed(2, 80),
    address: trimmed(3, 300),
    // Empty string from a cleared form field means "no phone".
    phone: z.union([phone, z.literal('').transform(() => undefined)]).optional(),
    receiptPrefix: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2,5}$/, 'Use 2-5 letters (A-Z)'),
  })
  .strict();

// receiptPrefix is deliberately absent: it is immutable, so .strict() rejects it (422).
export const updateBranchSchema = z
  .object({
    name: trimmed(2, 80).optional(),
    address: trimmed(3, 300).optional(),
    phone: z.union([phone, z.literal('').transform(() => null), z.null()]).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

export type ListBranchesQuery = z.infer<typeof listBranchesQuery>;
export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
