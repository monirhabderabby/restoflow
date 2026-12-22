import { z } from 'zod';
import { MAX_PAYMENT_POISHA } from '../orders/orders.schemas.js';

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const isoDate = z.iso.datetime({ offset: true });

/** A-07: phone bookings always carry a name and a phone (unlike POS, where phone is optional). */
const customerName = z.string().trim().min(1, 'Enter the guest name').max(80);
const customerPhone = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s()-]{2,19}$/, 'Enter a valid phone number');
const partySize = z.number().int().min(1).max(500);
const notes = z
  .string()
  .trim()
  .max(500)
  .transform((v) => (v === '' ? null : v));

const fee = z
  .object({
    type: z.enum(['ADVANCE', 'CHARGE']),
    amount: z.number().int().min(1, 'Amount must be more than 0').max(MAX_PAYMENT_POISHA),
  })
  .strict();

export const createBookingSchema = z
  .object({
    tableId: objectId,
    customerName,
    customerPhone,
    partySize: partySize.optional(),
    startAt: isoDate,
    endAt: isoDate.optional(),
    // Type and amount come together or not at all (R-BK-3).
    fee: fee.optional(),
    notes: notes.optional(),
  })
  .strict();

/** Reschedule, move table or fix guest details; only while BOOKED. The fee is never edited. */
export const updateBookingSchema = z
  .object({
    tableId: objectId.optional(),
    customerName: customerName.optional(),
    customerPhone: customerPhone.optional(),
    partySize: partySize.nullable().optional(),
    startAt: isoDate.optional(),
    endAt: isoDate.optional(),
    notes: notes.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to change');

export const listBookingsQuery = z
  .object({
    date: z.iso.date('Use a date like 2026-12-22'),
    status: z.enum(['BOOKED', 'SEATED', 'COMPLETED', 'CANCELLED']).optional(),
    tableId: objectId.optional(),
  })
  .strict();

export const cancelBookingSchema = z
  .object({ reason: z.string().trim().min(3, 'Give a reason (at least 3 characters)').max(300) })
  .strict();

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type UpdateBookingInput = z.infer<typeof updateBookingSchema>;
export type ListBookingsQuery = z.infer<typeof listBookingsQuery>;
export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;
