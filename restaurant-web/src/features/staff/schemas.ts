import { z } from 'zod';
import type { CreateStaffBody, Staff, StaffType, UpdateStaffBody } from './api';

const PHONE = /^\+?[0-9][0-9\s-]{5,19}$/;
const optionalText = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v) => v === '' || v.length >= min, message);

/** Mirrors backend rules for instant feedback; the server stays the authority. */
export const staffFormSchema = z
  .object({
    type: z.enum(['COUNTER', 'GENERAL']),
    branchId: z.string().min(1, 'Choose a branch'),
    name: z.string().trim().min(2, 'At least 2 characters').max(80),
    designation: optionalText(2, 60, 'At least 2 characters'),
    phone: z
      .string()
      .trim()
      .refine((v) => v === '' || PHONE.test(v), 'Enter a valid phone number'),
    homeAddress: optionalText(3, 300, 'At least 3 characters'),
    notes: z.string().trim().max(1000),
    avatarUrl: z.string().nullable(),
    email: z.string().trim(),
    password: z.string(),
  })
  .superRefine((v, ctx) => {
    // Credentials only exist for COUNTER staff; GENERAL staff can never log in.
    if (v.type !== 'COUNTER') return;
    if (!z.email().safeParse(v.email).success) {
      ctx.addIssue({ code: 'custom', path: ['email'], message: 'Enter a valid email' });
    }
    if (v.password.length < 10) {
      ctx.addIssue({ code: 'custom', path: ['password'], message: 'At least 10 characters' });
    }
  });

export type StaffFormValues = z.infer<typeof staffFormSchema>;

export const emptyStaffForm = (type: StaffType, branchId: string): StaffFormValues => ({
  type,
  branchId,
  name: '',
  designation: '',
  phone: '',
  homeAddress: '',
  notes: '',
  avatarUrl: null,
  email: '',
  password: '',
});

export const staffToForm = (s: Staff): StaffFormValues => ({
  type: s.type,
  branchId: s.branch.id,
  name: s.name,
  designation: s.designation ?? '',
  phone: s.phone ?? '',
  homeAddress: s.homeAddress ?? '',
  notes: s.notes ?? '',
  avatarUrl: s.avatarUrl,
  email: s.email ?? '',
  password: '',
});

/** Create body: blanks are omitted and credentials are sent for COUNTER only. */
export function toCreateBody(v: StaffFormValues): CreateStaffBody {
  const opt = (x: string) => (x.trim() === '' ? undefined : x.trim());
  return {
    branchId: v.branchId,
    type: v.type,
    name: v.name.trim(),
    phone: opt(v.phone),
    homeAddress: opt(v.homeAddress),
    designation: opt(v.designation),
    notes: opt(v.notes),
    avatarUrl: v.avatarUrl ?? undefined,
    ...(v.type === 'COUNTER' ? { credentials: { email: v.email.trim().toLowerCase(), password: v.password } } : {}),
  };
}

/** Update body: profile fields only (type, branch and login are not editable here); blanks clear. */
export function toUpdateBody(v: StaffFormValues): UpdateStaffBody {
  const clear = (x: string) => (x.trim() === '' ? null : x.trim());
  return {
    name: v.name.trim(),
    phone: clear(v.phone),
    homeAddress: clear(v.homeAddress),
    designation: clear(v.designation),
    notes: clear(v.notes),
    avatarUrl: v.avatarUrl,
  };
}

export const resetPasswordSchema = z.object({ password: z.string().min(10, 'At least 10 characters').max(100) });

