import { z } from 'zod';

export const updateSettingsSchema = z
  .object({ cutoffHour: z.number().int().min(0).max(23) })
  .strict();

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
