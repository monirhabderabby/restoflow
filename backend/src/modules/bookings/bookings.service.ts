import type { Booking, BookingFeeType, BookingStatus, Prisma } from '@prisma/client';
import { businessDayWindow } from '../../lib/business-day.js';
import { withConflictRetry } from '../../lib/conflict-retry.js';
import type { RequestContext } from '../../lib/context.js';
import { requireTenantId } from '../../lib/context.js';
import { AppError, notFound } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { assertBranchAccess } from '../../middleware/branchScope.js';
import { assertBranchActive } from '../branches/branches.service.js';
import { feeRefundOf, splitFeeRefund, type FeeRefund } from './advance-refund.js';
import type {
  CancelBookingInput,
  CreateBookingInput,
  ListBookingsQuery,
  UpdateBookingInput,
} from './bookings.schemas.js';

const MINUTE = 60 * 1000;
/** R-BK-1: a booking without an end time lasts 90 minutes. */
export const DEFAULT_DURATION_MIN = 90;
/** A booking typed in a few minutes late (guest already at the door) is still accepted. */
export const PAST_GRACE_MIN = 5;
/** Guards against typos such as 7 pm → 7 am next day; no real table booking runs longer. */
export const MAX_DURATION_MIN = 12 * 60;
/** Bookings are taken at most a year ahead. */
const MAX_AHEAD_MS = 366 * 24 * 60 * MINUTE;

/** Only these hold a table; CANCELLED and COMPLETED free it (DC-5). */
const ACTIVE: BookingStatus[] = ['BOOKED', 'SEATED'];

export type BookingDto = {
  id: string;
  branchId: string;
  tableId: string;
  tableCode: string;
  customerName: string;
  customerPhone: string;
  partySize: number | null;
  startAt: Date;
  endAt: Date;
  status: BookingStatus;
  fee: {
    type: BookingFeeType;
    amount: number;
    collectedAt: Date | null;
    returnedAt: Date | null;
    /** Q-006: what goes back and what is kept, as recorded, or as it would be if returned now. */
    refund: FeeRefund;
  } | null;
  notes: string | null;
  createdById: string;
  seatedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  /** The paid order that used this booking's ADVANCE as credit, if any (Q-001). */
  advanceAppliedTo: { orderId: string; receiptNo: string } | null;
  createdAt: Date;
};

type BookingWithTable = Booking & { table: { code: string } };
type AppliedMap = Map<string, { orderId: string; receiptNo: string }>;

function feeDto(b: Booking): BookingDto['fee'] {
  const refund = feeRefundOf(b);
  if (!b.feeType || !b.feeAmount || !refund) return null;
  return {
    type: b.feeType,
    amount: b.feeAmount,
    collectedAt: b.feeCollectedAt,
    returnedAt: b.feeReturnedAt,
    refund,
  };
}

const toDto = (b: BookingWithTable, applied: AppliedMap): BookingDto => ({
  id: b.id,
  branchId: b.branchId,
  tableId: b.tableId,
  tableCode: b.table.code,
  customerName: b.customerName,
  customerPhone: b.customerPhone,
  partySize: b.partySize,
  startAt: b.startAt,
  endAt: b.endAt,
  status: b.status,
  fee: feeDto(b),
  notes: b.notes,
  createdById: b.createdById,
  seatedAt: b.seatedAt,
  completedAt: b.completedAt,
  cancelledAt: b.cancelledAt,
  cancelReason: b.cancelReason,
  advanceAppliedTo: applied.get(b.id) ?? null,
  createdAt: b.createdAt,
});

/** Which of these bookings had their advance credited to a still-PAID order. */
async function appliedAdvances(bookingIds: string[]): Promise<AppliedMap> {
  if (bookingIds.length === 0) return new Map();
  const orders = await prisma.order.findMany({
    where: { bookingId: { in: bookingIds }, status: 'PAID' },
    select: { id: true, bookingId: true, receiptNo: true },
  });
  const map: AppliedMap = new Map();
  for (const o of orders) {
    if (o.bookingId) map.set(o.bookingId, { orderId: o.id, receiptNo: o.receiptNo });
  }
  return map;
}

async function single(b: BookingWithTable): Promise<BookingDto> {
  return toDto(b, await appliedAdvances([b.id]));
}

const invalid = (path: string, message: string): AppError =>
  new AppError(422, 'VALIDATION_ERROR', message, [{ path, message }]);

const dhakaTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dhaka',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const dhakaClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dhaka',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/** 409 naming the window already taken, in Dhaka time, so the counter can offer another slot. */
function bookingConflict(tableCode: string, clash: Booking): AppError {
  const message = `Table ${tableCode} is booked ${dhakaTime.format(clash.startAt)} – ${dhakaClock.format(clash.endAt)}`;
  return new AppError(409, 'BOOKING_CONFLICT', message, [{ path: 'startAt', message }]);
}

/** Window rules shared by create and reschedule. `checkPast` only when the start changes. */
function assertWindow(startAt: Date, endAt: Date, checkPast: boolean): void {
  if (endAt <= startAt) throw invalid('endAt', 'End time must be after the start time');
  if (endAt.getTime() - startAt.getTime() > MAX_DURATION_MIN * MINUTE) {
    throw invalid('endAt', `A booking can last at most ${MAX_DURATION_MIN / 60} hours`);
  }
  const now = Date.now();
  if (checkPast && startAt.getTime() < now - PAST_GRACE_MIN * MINUTE) {
    throw invalid('startAt', 'Start time is in the past');
  }
  if (startAt.getTime() > now + MAX_AHEAD_MS) {
    throw invalid('startAt', 'Bookings can be made up to one year ahead');
  }
}

/** The table must belong to this branch (another branch's or tenant's table → 404) and be in use. */
async function tableInBranch(branchId: string, tableId: string) {
  const table = await prisma.diningTable.findFirst({ where: { id: tableId, branchId } });
  if (!table) throw notFound('Table not found');
  if (!table.isActive) throw invalid('tableId', `Table ${table.code} is not in use`);
  return table;
}

/**
 * DC-5 / AD-06. Every writer first bumps the table's lockVersion inside the transaction, so two
 * writers on one table always collide on that document: Mongo aborts one (write conflict) and it
 * reruns from scratch, now seeing the other's booking. The overlap query therefore always sees
 * every committed booking for the table.
 */
async function writeIfFree(
  table: { id: string; code: string },
  startAt: Date,
  endAt: Date,
  excludeId: string | null,
  write: (tx: Prisma.TransactionClient) => Promise<BookingWithTable>,
): Promise<BookingWithTable> {
  return withConflictRetry(() =>
    prisma.$transaction(
      async (tx) => {
        await tx.diningTable.update({
          where: { id: table.id },
          data: { lockVersion: { increment: 1 } },
        });
        const clash = await tx.booking.findFirst({
          where: {
            tableId: table.id,
            status: { in: ACTIVE },
            // Touching windows (end == next start) do not overlap.
            startAt: { lt: endAt },
            endAt: { gt: startAt },
            ...(excludeId ? { id: { not: excludeId } } : {}),
          },
          orderBy: { startAt: 'asc' },
        });
        if (clash) throw bookingConflict(table.code, clash);
        return write(tx);
      },
      { maxWait: 10_000, timeout: 10_000 },
    ),
  );
}

const withTable = { table: { select: { code: true } } } as const;

async function activeBranch(ctx: RequestContext, branchId: string) {
  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  assertBranchAccess(ctx, branch);
  if (!branch) throw notFound('Branch not found');
  assertBranchActive(branch);
  return branch;
}

export async function createBooking(
  ctx: RequestContext,
  branchId: string,
  input: CreateBookingInput,
): Promise<BookingDto> {
  await activeBranch(ctx, branchId);
  const table = await tableInBranch(branchId, input.tableId);
  const startAt = new Date(input.startAt);
  const endAt = input.endAt
    ? new Date(input.endAt)
    : new Date(startAt.getTime() + DEFAULT_DURATION_MIN * MINUTE);
  assertWindow(startAt, endAt, true);

  const created = await writeIfFree(table, startAt, endAt, null, (tx) =>
    tx.booking.create({
      data: {
        branchId,
        tableId: table.id,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        partySize: input.partySize ?? null,
        startAt,
        endAt,
        feeType: input.fee?.type ?? null,
        feeAmount: input.fee?.amount ?? null,
        feeCollectedAt: input.fee ? new Date() : null,
        notes: input.notes ?? null,
        createdById: ctx.userId,
      },
      include: withTable,
    }),
  );
  return single(created);
}

async function loadAccessible(ctx: RequestContext, id: string) {
  const booking = await prisma.booking.findUnique({
    where: { id },
    include: { ...withTable, branch: true },
  });
  if (!booking) throw notFound('Booking not found');
  // Other tenant → 404; another branch of the tenant → 403 (COUNTER is the only role here).
  assertBranchAccess(ctx, booking.branch);
  return booking;
}

export async function getBooking(ctx: RequestContext, id: string): Promise<BookingDto> {
  return single(await loadAccessible(ctx, id));
}

/** Bookings that overlap the business day `date` (cutoff hour from tenant settings), by start. */
export async function listBookings(
  ctx: RequestContext,
  branchId: string,
  query: ListBookingsQuery,
): Promise<BookingDto[]> {
  const tenantId = requireTenantId(ctx);
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { cutoffHour: true },
  });
  const { start, end } = businessDayWindow(query.date, tenant?.cutoffHour ?? 4);
  const rows = await prisma.booking.findMany({
    where: {
      branchId,
      startAt: { lt: end },
      endAt: { gt: start },
      ...(query.status ? { status: query.status } : {}),
      ...(query.tableId ? { tableId: query.tableId } : {}),
    },
    include: withTable,
    orderBy: [{ startAt: 'asc' }, { createdAt: 'asc' }],
    take: 500,
  });
  const applied = await appliedAdvances(rows.map((b) => b.id));
  return rows.map((b) => toDto(b, applied));
}

const notBooked = (): AppError =>
  new AppError(409, 'INVALID_TRANSITION', 'Only bookings that are still booked can be changed');

export async function updateBooking(
  ctx: RequestContext,
  id: string,
  input: UpdateBookingInput,
): Promise<BookingDto> {
  const current = await loadAccessible(ctx, id);
  if (current.status !== 'BOOKED') throw notBooked();
  assertBranchActive(current.branch);

  const startAt = input.startAt ? new Date(input.startAt) : current.startAt;
  // A new start without a new end keeps the booking's length.
  const endAt = input.endAt
    ? new Date(input.endAt)
    : input.startAt
      ? new Date(startAt.getTime() + (current.endAt.getTime() - current.startAt.getTime()))
      : current.endAt;
  const moved =
    startAt.getTime() !== current.startAt.getTime() ||
    endAt.getTime() !== current.endAt.getTime() ||
    (input.tableId !== undefined && input.tableId !== current.tableId);

  const data: Prisma.BookingUncheckedUpdateManyInput = {
    ...(input.customerName !== undefined ? { customerName: input.customerName } : {}),
    ...(input.customerPhone !== undefined ? { customerPhone: input.customerPhone } : {}),
    ...(input.partySize !== undefined ? { partySize: input.partySize } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
  };

  // The status filter keeps a concurrent seat/cancel from being overwritten.
  const save = async (
    tx: Prisma.TransactionClient,
    extra: Prisma.BookingUncheckedUpdateManyInput,
  ) => {
    const res = await tx.booking.updateMany({
      where: { id, status: 'BOOKED' },
      data: { ...data, ...extra },
    });
    if (res.count === 0) throw notBooked();
    const fresh = await tx.booking.findUnique({ where: { id }, include: withTable });
    if (!fresh) throw notFound('Booking not found');
    return fresh;
  };

  if (!moved) return single(await prisma.$transaction((tx) => save(tx, {})));

  assertWindow(startAt, endAt, startAt.getTime() !== current.startAt.getTime());
  const table = await tableInBranch(current.branchId, input.tableId ?? current.tableId);
  const updated = await writeIfFree(table, startAt, endAt, id, (tx) =>
    save(tx, { tableId: table.id, startAt, endAt }),
  );
  return single(updated);
}

/**
 * R-BK-4 / A-05: BOOKED → SEATED → COMPLETED, or BOOKED → CANCELLED. The expected status is
 * part of the update filter, so of two simultaneous requests only one wins.
 */
async function move(
  ctx: RequestContext,
  id: string,
  from: BookingStatus,
  data: (b: Booking) => Prisma.BookingUncheckedUpdateManyInput,
  message: string,
): Promise<BookingDto> {
  const booking = await loadAccessible(ctx, id);
  const res = await prisma.booking.updateMany({
    where: { id, status: from },
    data: data(booking),
  });
  if (res.count === 0) throw new AppError(409, 'INVALID_TRANSITION', message);
  return getBooking(ctx, id);
}

export const seatBooking = (ctx: RequestContext, id: string): Promise<BookingDto> =>
  move(
    ctx,
    id,
    'BOOKED',
    () => ({ status: 'SEATED', seatedAt: new Date() }),
    'Only booked guests can be seated',
  );

export const completeBooking = (ctx: RequestContext, id: string): Promise<BookingDto> =>
  move(
    ctx,
    id,
    'SEATED',
    () => ({ status: 'COMPLETED', completedAt: new Date() }),
    'Only seated bookings can be completed',
  );

/** Q-004 / Q-006: cancelling returns a CHARGE in full and an ADVANCE minus the 20 % kept. */
export const cancelBooking = (
  ctx: RequestContext,
  id: string,
  input: CancelBookingInput,
): Promise<BookingDto> =>
  move(
    ctx,
    id,
    'BOOKED',
    (b) => {
      const now = new Date();
      return {
        status: 'CANCELLED',
        cancelledAt: now,
        cancelReason: input.reason,
        ...(b.feeType && b.feeAmount
          ? {
              feeReturnedAt: now,
              feeReturnedAmount: splitFeeRefund(b.feeType, b.feeAmount).returned,
            }
          : {}),
      };
    },
    'Only bookings that are still booked can be cancelled',
  );
