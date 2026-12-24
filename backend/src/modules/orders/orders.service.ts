import { randomUUID } from 'node:crypto';
import type { Order, OrderStatus, Prisma } from '@prisma/client';
import type { RequestContext } from '../../lib/context.js';
import { requireTenantId } from '../../lib/context.js';
import { AppError, forbidden, notFound } from '../../lib/errors.js';
import { multiplyMinor, sumMinor } from '../../lib/money.js';
import { isUniqueViolation } from '../../lib/objectId.js';
import { prisma } from '../../lib/prisma.js';
import { assertBranchAccess } from '../../middleware/branchScope.js';
import { withConflictRetry } from '../../lib/conflict-retry.js';
import { assertBranchActive } from '../branches/branches.service.js';
import type { FeeRefund } from '../bookings/advance-refund.js';
import {
  advanceRefunds,
  claimAdvance,
  resolveAdvanceCredit,
  returnAdvance,
} from './advance-credit.js';
import type { CreateOrderInput, ReasonInput, SearchOrdersInput } from './orders.schemas.js';

export type OrderDto = {
  id: string;
  branchId: string;
  receiptNo: string;
  receiptSeq: number;
  status: OrderStatus;
  customerPhone: string | null;
  items: {
    menuItemId: string;
    name: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }[];
  payments: { method: string; amount: number }[];
  subtotal: number;
  total: number;
  advanceCredit: number;
  bookingId: string | null;
  /**
   * Q-006, only for orders that used a booking advance: how the advance splits when the order is
   * refunded (PAID: what would be handed back; REFUNDED: what was). Null otherwise.
   */
  advanceRefund: FeeRefund | null;
  createdById: string;
  createdByName: string;
  statusReason: string | null;
  statusChangedAt: Date | null;
  statusChangedById: string | null;
  createdAt: Date;
};

/** Receipt view adds the branch block printed on the receipt (tenant branding is public). */
export type OrderDetailDto = OrderDto & {
  branch: { id: string; name: string; address: string; phone: string | null };
};

const toDto = (o: Order, advanceRefund: FeeRefund | null): OrderDto => ({
  id: o.id,
  branchId: o.branchId,
  receiptNo: o.receiptNo,
  receiptSeq: o.receiptSeq,
  status: o.status,
  customerPhone: o.customerPhone,
  items: o.items.map((i) => ({
    menuItemId: i.menuItemId,
    name: i.name,
    unitPrice: i.unitPrice,
    quantity: i.quantity,
    lineTotal: i.lineTotal,
  })),
  payments: o.payments.map((p) => ({ method: p.method, amount: p.amount })),
  subtotal: o.subtotal,
  total: o.total,
  advanceCredit: o.advanceCredit,
  bookingId: o.bookingId,
  advanceRefund,
  createdById: o.createdById,
  createdByName: o.createdByName,
  statusReason: o.statusReason,
  statusChangedAt: o.statusChangedAt,
  statusChangedById: o.statusChangedById,
  createdAt: o.createdAt,
});

async function toDtos(orders: Order[]): Promise<OrderDto[]> {
  const refundOf = await advanceRefunds(orders);
  return orders.map((o) => toDto(o, refundOf(o)));
}

async function single(order: Order): Promise<OrderDto> {
  const refundOf = await advanceRefunds([order]);
  return toDto(order, refundOf(order));
}

export const formatReceiptNo = (prefix: string, seq: number): string =>
  `${prefix}-${String(seq).padStart(6, '0')}`;

// ---------------------------------------------------------------------------
// Checkout

export type CheckoutResult = { order: OrderDto; replayed: boolean };

/** Same item twice in one request = one line with the quantities added. */
function mergeLines(items: CreateOrderInput['items']): Map<string, number> {
  const lines = new Map<string, number>();
  for (const { menuItemId, quantity } of items) {
    lines.set(menuItemId, (lines.get(menuItemId) ?? 0) + quantity);
  }
  for (const [menuItemId, quantity] of lines) {
    if (quantity > 999) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Validation failed', [
        { path: 'items', message: `Quantity for ${menuItemId} is more than 999` },
      ]);
    }
  }
  return lines;
}

async function snapshotItems(tenantId: string, lines: Map<string, number>) {
  const ids = [...lines.keys()];
  const found = await prisma.menuItem.findMany({ where: { id: { in: ids }, tenantId } });
  if (found.length !== ids.length) throw notFound('Menu item not found');
  const inactive = found.filter((m) => !m.isActive);
  if (inactive.length > 0) {
    throw new AppError(
      422,
      'ITEM_INACTIVE',
      'Some items are no longer on sale',
      inactive.map((m) => ({ path: 'items', message: `${m.name} is switched off` })),
    );
  }
  const byId = new Map(found.map((m) => [m.id, m]));
  // Keep the cashier's order of lines on the receipt.
  return ids.map((id) => {
    const m = byId.get(id);
    if (!m) throw notFound('Menu item not found');
    const quantity = lines.get(id) ?? 0;
    return {
      menuItemId: m.id,
      name: m.name,
      unitPrice: m.basePrice,
      quantity,
      lineTotal: multiplyMinor(m.basePrice, quantity),
    };
  });
}

async function staffName(ctx: RequestContext, tenantId: string): Promise<string> {
  const profile = await prisma.staffProfile.findFirst({
    where: { userId: ctx.userId, tenantId, isActive: true },
    select: { name: true },
  });
  return profile?.name ?? ctx.email;
}

const findByKey = (branchId: string, idempotencyKey: string) =>
  prisma.order.findUnique({ where: { branchId_idempotencyKey: { branchId, idempotencyKey } } });

export async function checkout(
  ctx: RequestContext,
  branchId: string,
  input: CreateOrderInput,
  clientKey: string | null,
): Promise<CheckoutResult> {
  const tenantId = requireTenantId(ctx);
  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  assertBranchAccess(ctx, branch);
  if (!branch) throw notFound('Branch not found');

  // A retried request (double tap, network retry) returns the order it already created.
  if (clientKey) {
    const existing = await findByKey(branchId, clientKey);
    if (existing) return { order: await single(existing), replayed: true };
  }
  assertBranchActive(branch);

  const items = await snapshotItems(tenantId, mergeLines(input.items));
  const subtotal = sumMinor(items.map((i) => i.lineTotal));
  const total = subtotal; // A-01: no tax, service charge or discount in v1
  const advanceCredit = input.bookingId
    ? await resolveAdvanceCredit({ branchId, bookingId: input.bookingId, total })
    : 0;
  const paid = sumMinor(input.payments.map((p) => p.amount));
  const due = total - advanceCredit;
  if (paid !== due) {
    throw new AppError(422, 'PAYMENT_MISMATCH', 'Payments must equal the amount due', [
      { path: 'payments', message: `Expected ${due}, received ${paid}` },
    ]);
  }

  const createdByName = await staffName(ctx, tenantId);
  const idempotencyKey = clientKey ?? `srv_${randomUUID()}`;
  // Created once, outside the transaction, so the transaction only ever increments.
  await prisma.receiptCounter
    .upsert({ where: { branchId }, create: { branchId, seq: 0 }, update: {} })
    .catch((e: unknown) => {
      if (!isUniqueViolation(e)) throw e; // a parallel first checkout created it
    });

  try {
    const order = await withConflictRetry(() =>
      prisma.$transaction(
        async (tx) => {
          if (advanceCredit > 0 && input.bookingId) await claimAdvance(tx, input.bookingId);
          const counter = await tx.receiptCounter.update({
            where: { branchId },
            data: { seq: { increment: 1 } },
          });
          return tx.order.create({
            data: {
              branchId,
              receiptSeq: counter.seq,
              receiptNo: formatReceiptNo(branch.receiptPrefix, counter.seq),
              status: 'PAID',
              customerPhone: input.customerPhone,
              items,
              subtotal,
              total,
              advanceCredit,
              bookingId: advanceCredit > 0 ? (input.bookingId ?? null) : null,
              idempotencyKey,
              payments: input.payments,
              createdById: ctx.userId,
              createdByName,
            },
          });
        },
        { maxWait: 10_000, timeout: 10_000 },
      ),
    );
    return { order: await single(order), replayed: false };
  } catch (e) {
    // Two requests with the same key raced: the loser returns the winner's order.
    if (clientKey && isUniqueViolation(e)) {
      const existing = await findByKey(branchId, clientKey);
      if (existing) return { order: await single(existing), replayed: true };
    }
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Reads

/** Which branches a search may cover: COUNTER its own; ADMIN one branch of the tenant or all of them. */
async function searchScope(
  ctx: RequestContext,
  branchId: string | undefined,
): Promise<Prisma.OrderWhereInput> {
  const tenantId = requireTenantId(ctx);
  const target = branchId ?? (ctx.role === 'COUNTER' ? ctx.branchId : null);
  if (target) {
    const branch = await prisma.branch.findUnique({
      where: { id: target },
      select: { id: true, tenantId: true },
    });
    assertBranchAccess(ctx, branch);
    return { branchId: target };
  }
  if (ctx.role !== 'ADMIN') throw forbidden();
  const branches = await prisma.branch.findMany({ where: { tenantId }, select: { id: true } });
  return { branchId: { in: branches.map((b) => b.id) } };
}

export async function searchOrders(
  ctx: RequestContext,
  query: SearchOrdersInput,
): Promise<{ data: OrderDto[]; meta: { page: number; pageSize: number; total: number } }> {
  const where: Prisma.OrderWhereInput = {
    ...(await searchScope(ctx, query.branchId)),
    ...(query.status ? { status: query.status } : {}),
    ...(query.from || query.to
      ? {
          createdAt: {
            ...(query.from ? { gte: new Date(query.from) } : {}),
            ...(query.to ? { lt: new Date(query.to) } : {}),
          },
        }
      : {}),
    ...(query.q
      ? {
          OR: [
            { receiptNo: { contains: query.q, mode: 'insensitive' } },
            { customerPhone: { contains: query.q } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { receiptSeq: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.order.count({ where }),
  ]);
  return { data: await toDtos(rows), meta: { page: query.page, pageSize: query.pageSize, total } };
}

async function loadAccessibleOrder(ctx: RequestContext, id: string) {
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      branch: { select: { id: true, tenantId: true, name: true, address: true, phone: true } },
    },
  });
  if (!order) throw notFound('Order not found');
  // Other tenant -> 404; a counter reading another branch's order -> 403; ADMIN any branch.
  assertBranchAccess(ctx, order.branch);
  return order;
}

export async function getOrder(ctx: RequestContext, id: string): Promise<OrderDetailDto> {
  const order = await loadAccessibleOrder(ctx, id);
  const { branch } = order;
  return {
    ...(await single(order)),
    branch: { id: branch.id, name: branch.name, address: branch.address, phone: branch.phone },
  };
}

// ---------------------------------------------------------------------------
// Void / refund

type Transition = 'VOIDED' | 'REFUNDED';

/**
 * PAID -> VOIDED | REFUNDED, terminal. The status check sits in the update filter so two
 * concurrent requests cannot both succeed. A refund also pays out 80 % of a booking advance the
 * order used (Q-006), in the same transaction. Archived branches still allow it (history only).
 */
async function transition(
  ctx: RequestContext,
  id: string,
  to: Transition,
  input: ReasonInput,
): Promise<OrderDto> {
  // Q-005: ADMIN may refund any order of the tenant at any time, but never void.
  if (ctx.role === 'ADMIN' && to === 'VOIDED')
    throw forbidden('Only counter staff can void orders');
  const order = await loadAccessibleOrder(ctx, id);
  const fresh = await withConflictRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const now = new Date();
        const updated = await tx.order.updateMany({
          where: { id: order.id, status: 'PAID' },
          data: {
            status: to,
            statusReason: input.reason,
            statusChangedAt: now,
            statusChangedById: ctx.userId,
          },
        });
        if (updated.count === 0) {
          throw new AppError(
            409,
            'INVALID_TRANSITION',
            `Only paid orders can be ${to === 'VOIDED' ? 'voided' : 'refunded'}`,
          );
        }
        if (to === 'REFUNDED' && order.bookingId) await returnAdvance(tx, order.bookingId, now);
        return tx.order.findUnique({ where: { id: order.id } });
      },
      { maxWait: 10_000, timeout: 10_000 },
    ),
  );
  if (!fresh) throw notFound('Order not found');
  return single(fresh);
}

export const voidOrder = (ctx: RequestContext, id: string, input: ReasonInput) =>
  transition(ctx, id, 'VOIDED', input);
export const refundOrder = (ctx: RequestContext, id: string, input: ReasonInput) =>
  transition(ctx, id, 'REFUNDED', input);
