import { z } from 'zod';

/** Mirrors backend rules; codes are stored upper-case, so "t1" and "T1" are the same table. */
export const tableFormSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9 -]{0,11}$/, 'Use up to 12 letters, digits, spaces or dashes, e.g. T1'),
  capacity: z.coerce
    .number<string>({ error: 'Enter the number of seats' })
    .int('Whole seats only')
    .min(1, 'At least 1 seat')
    .max(50, 'At most 50 seats'),
  isActive: z.boolean(),
});
export type TableFormInput = z.input<typeof tableFormSchema>;
export type TableFormValues = z.output<typeof tableFormSchema>;
