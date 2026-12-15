import { z } from 'zod';

/** Mirrors backend rules for instant feedback; the server stays the authority. */
export const branchFormSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(80),
  address: z.string().trim().min(3, 'Enter the branch address').max(300),
  phone: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\+?[0-9][0-9\s-]{5,19}$/.test(v), 'Enter a valid phone number'),
  receiptPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2,5}$/, 'Use 2–5 letters (A–Z)'),
});
export type BranchFormValues = z.infer<typeof branchFormSchema>;

/** Suggests a receipt prefix from the branch name ("Gulshan 2" -> "GUL"). */
export function suggestPrefix(name: string): string {
  return name
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 3);
}
