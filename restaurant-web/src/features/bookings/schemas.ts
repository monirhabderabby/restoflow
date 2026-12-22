import { z } from 'zod';
import { parseTaka } from '@/lib/money';
import type { BookingFeeType, CreateBookingBody, UpdateBookingBody } from './api';
import { windowFromForm } from './time';

export const FEE_CHOICES = ['NONE', 'ADVANCE', 'CHARGE'] as const;
export type FeeChoice = (typeof FEE_CHOICES)[number];

const PHONE = /^\+?[0-9][0-9\s()-]{2,19}$/;
const TIME = /^\d{2}:\d{2}$/;

/** Form values are all text (inputs); `toCreateBody` / `toUpdateBody` turn them into API bodies. */
export const bookingFormSchema = z
  .object({
    tableId: z.string().min(1, 'Choose a table'),
    date: z.iso.date('Choose a date'),
    start: z.string().regex(TIME, 'Choose a start time'),
    end: z.union([z.literal(''), z.string().regex(TIME, 'Choose an end time')]),
    customerName: z.string().trim().min(1, 'Enter the guest name').max(80),
    customerPhone: z.string().trim().regex(PHONE, 'Enter a valid phone number'),
    partySize: z.union([
      z.literal(''),
      z
        .string()
        .regex(/^\d{1,3}$/, 'Enter a number of guests')
        .refine((v) => Number(v) >= 1 && Number(v) <= 500, 'Between 1 and 500 guests'),
    ]),
    feeType: z.enum(FEE_CHOICES),
    feeAmount: z.string(),
    notes: z.string().max(500, 'Keep notes under 500 characters'),
  })
  .superRefine((v, ctx) => {
    if (v.feeType === 'NONE') return;
    const minor = parseTaka(v.feeAmount);
    if (minor === null || minor <= 0) {
      ctx.addIssue({ code: 'custom', path: ['feeAmount'], message: 'Enter the fee in taka, e.g. 500' });
    }
  });

export type BookingFormValues = z.infer<typeof bookingFormSchema>;

export const emptyBookingForm = (date: string, tableId = '', start = ''): BookingFormValues => ({
  tableId,
  date,
  start,
  end: '',
  customerName: '',
  customerPhone: '',
  partySize: '',
  feeType: 'NONE',
  feeAmount: '',
  notes: '',
});

export function toCreateBody(v: BookingFormValues, cutoffHour: number): CreateBookingBody {
  const amount = parseTaka(v.feeAmount);
  const notes = v.notes.trim();
  return {
    tableId: v.tableId,
    customerName: v.customerName.trim(),
    customerPhone: v.customerPhone.trim(),
    ...windowFromForm(v.date, v.start, v.end, cutoffHour),
    ...(v.partySize ? { partySize: Number(v.partySize) } : {}),
    ...(v.feeType !== 'NONE' && amount ? { fee: { type: v.feeType as BookingFeeType, amount } } : {}),
    ...(notes ? { notes } : {}),
  };
}

/** Reschedule/edit: always sends the full window, so an emptied end time means "90 minutes". */
export function toUpdateBody(v: BookingFormValues, cutoffHour: number): UpdateBookingBody {
  const window = windowFromForm(v.date, v.start, v.end, cutoffHour);
  const endAt = window.endAt ?? new Date(Date.parse(window.startAt) + 90 * 60 * 1000).toISOString();
  return {
    tableId: v.tableId,
    customerName: v.customerName.trim(),
    customerPhone: v.customerPhone.trim(),
    startAt: window.startAt,
    endAt,
    partySize: v.partySize ? Number(v.partySize) : null,
    notes: v.notes.trim() || null,
  };
}
