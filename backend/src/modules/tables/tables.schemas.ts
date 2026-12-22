import { z } from 'zod';

// Upper-cased so "t1" and "T1" can't both exist in one branch (the unique index is case-sensitive).
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9 -]{0,11}$/, 'Use 1-12 letters, digits, spaces or hyphens');
const capacity = z
  .number()
  .int('Seats must be a whole number')
  .min(1, 'At least 1 seat')
  .max(50, 'At most 50 seats');

export const listTablesQuery = z.object({}).strict();

export const createTableSchema = z.object({ code, capacity }).strict();

// branchId is absent on purpose: a table never moves between branches (bookings hang off it).
export const updateTableSchema = z
  .object({
    code: code.optional(),
    capacity: capacity.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

export type CreateTableInput = z.infer<typeof createTableSchema>;
export type UpdateTableInput = z.infer<typeof updateTableSchema>;
