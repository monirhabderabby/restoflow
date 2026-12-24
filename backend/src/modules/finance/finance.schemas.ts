import { z } from 'zod';

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');

export const financeSummaryQuery = z
  .object({
    branchId: z.union([z.literal('all'), objectId]).default('all'),
    period: z.enum(['day', 'week', 'month']).default('day'),
    /** Business day (Dhaka); defaults to today's. */
    date: z.iso
      .date('Use a date like 2026-12-22')
      .refine((d) => d >= '2000-01-01' && d <= '2100-12-31', 'Date is out of range')
      .optional(),
  })
  .strict();

export type FinanceSummaryQuery = z.infer<typeof financeSummaryQuery>;
