import { z } from 'zod';
import { isEdgeStoreUrl } from '../../lib/urls.js';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const objectId = z.string().regex(OBJECT_ID, 'Invalid id');
const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s-]{5,19}$/, 'Enter a valid phone number');
const avatarUrl = z
  .string()
  .trim()
  .refine(isEdgeStoreUrl, 'Avatar must be an uploaded EdgeStore https URL');
const password = z.string().min(10, 'At least 10 characters').max(100);

/** Optional text on create: an empty form field means "not set". */
const optionalOnCreate = <T extends z.ZodType<string>>(s: T) =>
  z.union([s, z.literal('').transform(() => undefined)]).optional();
/** Optional text on update: "" or null clears the stored value. */
const clearableOnUpdate = <T extends z.ZodType<string>>(s: T) =>
  z.union([s, z.literal('').transform(() => null), z.null()]).optional();

const profileFields = {
  phone,
  homeAddress: trimmed(3, 300),
  designation: trimmed(2, 60),
  notes: trimmed(1, 1000),
  avatarUrl,
};

export const staffTypeSchema = z.enum(['COUNTER', 'GENERAL']);

export const listStaffQuery = z
  .object({
    branchId: objectId.optional(),
    type: staffTypeSchema.optional(),
    status: z.enum(['ACTIVE', 'INACTIVE', 'ALL']).default('ALL'),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

// role, tenantId, userId and isActive are absent on purpose: .strict() rejects them (422).
export const createStaffSchema = z
  .object({
    branchId: objectId,
    type: staffTypeSchema,
    name: trimmed(2, 80),
    phone: optionalOnCreate(profileFields.phone),
    homeAddress: optionalOnCreate(profileFields.homeAddress),
    designation: optionalOnCreate(profileFields.designation),
    notes: optionalOnCreate(profileFields.notes),
    avatarUrl: optionalOnCreate(profileFields.avatarUrl),
    credentials: z
      .object({ email: z.string().trim().toLowerCase().email().max(254), password })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.type === 'COUNTER' && !v.credentials) {
      ctx.addIssue({
        code: 'custom',
        path: ['credentials'],
        message: 'Counter staff need login credentials',
      });
    }
    if (v.type === 'GENERAL' && v.credentials) {
      ctx.addIssue({
        code: 'custom',
        path: ['credentials'],
        message: 'General staff cannot have login credentials',
      });
    }
  });

// type and branchId are not patchable: type is immutable, branch changes go through /transfer.
export const updateStaffSchema = z
  .object({
    name: trimmed(2, 80).optional(),
    phone: clearableOnUpdate(profileFields.phone),
    homeAddress: clearableOnUpdate(profileFields.homeAddress),
    designation: clearableOnUpdate(profileFields.designation),
    notes: clearableOnUpdate(profileFields.notes),
    avatarUrl: clearableOnUpdate(profileFields.avatarUrl),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

export const transferStaffSchema = z.object({ toBranchId: objectId }).strict();

export const resetPasswordSchema = z.object({ password }).strict();

export type ListStaffQuery = z.infer<typeof listStaffQuery>;
export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
export type TransferStaffInput = z.infer<typeof transferStaffSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
