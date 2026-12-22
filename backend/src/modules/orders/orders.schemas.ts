import { z } from 'zod';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const objectId = z.string().regex(OBJECT_ID, 'Invalid id');

export const PAYMENT_METHODS = ['CASH', 'BKASH', 'NAGAD', 'CARD'] as const;
/** Upper bound for one payment line (poisha): far above any real bill, well inside safe integers. */
export const MAX_PAYMENT_POISHA = 10_000_000_000;

const itemLine = z
  .object({
    menuItemId: objectId,
    quantity: z.number().int().min(1).max(999),
  })
  .strict();

const payment = z
  .object({
    method: z.enum(PAYMENT_METHODS),
    amount: z.number().int().min(1, 'Amount must be more than 0').max(MAX_PAYMENT_POISHA),
  })
  .strict();

/**
 * Optional and never required for a sale (R-POS-2). Lenient on purpose: digits with
 * optional +, spaces, dashes or brackets; "" means "not given".
 */
const customerPhone = z
  .union([
    z.literal('').transform(() => null),
    z
      .string()
      .trim()
      .transform((v) => (v === '' ? null : v))
      .refine(
        (v) => v === null || /^\+?[0-9][0-9\s()-]{2,19}$/.test(v),
        'Enter a valid phone number',
      ),
    z.null(),
  ])
  .optional()
  .transform((v) => v ?? null);

// Prices are absent on purpose: .strict() rejects any client price (server computes all money).
export const createOrderSchema = z
  .object({
    items: z.array(itemLine).min(1, 'Add at least one item').max(100),
    // May be empty only when a booking advance covers the whole bill (checked in the service).
    payments: z
      .array(payment)
      .max(4)
      .refine(
        (ps) => new Set(ps.map((p) => p.method)).size === ps.length,
        'Use each payment method once',
      ),
    customerPhone,
    bookingId: objectId.optional(),
  })
  .strict();

const isoDate = z.iso.datetime({ offset: true });

/**
 * Search is a POST so phone numbers travel in the body, never in URLs (request URLs are logged).
 * COUNTER: own branch only (branchId optional). ADMIN: one branch or, without branchId, all branches.
 */
export const searchOrdersSchema = z
  .object({
    branchId: objectId.optional(),
    from: isoDate.optional(),
    to: isoDate.optional(),
    status: z.enum(['PAID', 'VOIDED', 'REFUNDED']).optional(),
    q: z.string().trim().min(1).max(40).optional(),
    page: z.number().int().min(1).default(1),
    pageSize: z.number().int().min(1).max(100).default(20),
  })
  .strict();

export const reasonSchema = z
  .object({ reason: z.string().trim().min(3, 'Give a reason (at least 3 characters)').max(300) })
  .strict();

/** Client-chosen retry key (e.g. a UUID per checkout attempt). */
export const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,100}$/;

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type SearchOrdersInput = z.infer<typeof searchOrdersSchema>;
export type ReasonInput = z.infer<typeof reasonSchema>;
