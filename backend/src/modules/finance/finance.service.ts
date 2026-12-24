import type { BranchStatus, PaymentMethod } from '@prisma/client';
import { z } from 'zod';
import { businessDateOf, periodWindow, type PeriodWindow } from '../../lib/business-day.js';
import type { RequestContext } from '../../lib/context.js';
import { requireTenantId } from '../../lib/context.js';
import { notFound } from '../../lib/errors.js';
import { sumMinor } from '../../lib/money.js';
import { prisma } from '../../lib/prisma.js';
import { assertBranchAccess } from '../../middleware/branchScope.js';
import type { FinanceSummaryQuery } from './finance.schemas.js';

export type FinanceSummaryDto = {
  range: {
    from: Date;
    /** Exclusive. */
    to: Date;
    /** The business day asked for (today's when the request had none). */
    date: string;
    label: string;
    cutoffHour: number;
  };
  branchScope: string;
  grossPaidSales: number;
  orderCount: number;
  averageOrderValue: number;
  paymentTotals: Record<PaymentMethod, number>;
  /** Q-001: Σ paymentTotals + advanceCreditsApplied = grossPaidSales. */
  advanceCreditsApplied: number;
  voided: { count: number; total: number };
  refunded: { count: number; total: number };
  bookingFees: { ADVANCE: number; CHARGE: number; total: number };
  /** One row per branch (archived included) when the scope is `all`, otherwise empty. */
  perBranch: {
    branchId: string;
    name: string;
    status: BranchStatus;
    grossPaidSales: number;
    orderCount: number;
  }[];
};

type BranchRow = { id: string; name: string; status: BranchStatus };

/** The branches a report covers. This tenant-filtered list is the only source of branch ids. */
async function scopeBranches(ctx: RequestContext, branchId: string): Promise<BranchRow[]> {
  const select = { id: true, tenantId: true, name: true, status: true } as const;
  if (branchId === 'all') {
    return prisma.branch.findMany({
      where: { tenantId: requireTenantId(ctx) },
      select,
      orderBy: { name: 'asc' },
    });
  }
  const branch = await prisma.branch.findUnique({ where: { id: branchId }, select });
  assertBranchAccess(ctx, branch);
  if (!branch) throw notFound('Branch not found');
  return [branch];
}

// Sums are 64-bit in Mongo and may arrive as extended JSON once they pass 32 bits.
const int = z
  .union([
    z.number(),
    z.object({ $numberLong: z.string() }).transform((v) => Number(v.$numberLong)),
  ])
  .pipe(z.number().int());
const oid = z.object({ $oid: z.string() }).transform((v) => v.$oid);

const orderRows = z.array(
  z.object({
    _id: z.object({ branchId: oid, status: z.enum(['PAID', 'VOIDED', 'REFUNDED']) }),
    count: int,
    total: int,
    credit: int,
    CASH: int,
    BKASH: int,
    NAGAD: int,
    CARD: int,
  }),
);
const feeRows = z.array(z.object({ _id: z.enum(['ADVANCE', 'CHARGE']), collected: int }));

const matchWindow = (branches: BranchRow[], field: string, w: PeriodWindow) => ({
  branchId: { $in: branches.map((b) => ({ $oid: b.id })) },
  [field]: { $gte: { $date: w.start.toISOString() }, $lt: { $date: w.end.toISOString() } },
});

const sumOfMethod = (method: PaymentMethod) => ({
  $sum: {
    $sum: {
      $map: {
        input: { $filter: { input: '$payments', cond: { $eq: ['$$this.method', method] } } },
        in: '$$this.amount',
      },
    },
  },
});

/**
 * Totals per branch and status, bucketed by the sale's own day (Q-005). One pass computes every
 * figure, so a checkout or void landing meanwhile can never leave gross and payments disagreeing.
 */
async function orderTotals(branches: BranchRow[], w: PeriodWindow) {
  const raw = await prisma.order.aggregateRaw({
    pipeline: [
      { $match: matchWindow(branches, 'createdAt', w) },
      {
        $group: {
          _id: { branchId: '$branchId', status: '$status' },
          count: { $sum: 1 },
          total: { $sum: '$total' },
          credit: { $sum: '$advanceCredit' },
          CASH: sumOfMethod('CASH'),
          BKASH: sumOfMethod('BKASH'),
          NAGAD: sumOfMethod('NAGAD'),
          CARD: sumOfMethod('CARD'),
        },
      },
    ],
  });
  return orderRows.parse(raw);
}

/** Fees by the day they were collected, less what went back to the guest (Q-004, Q-006). */
async function feeTotals(branches: BranchRow[], w: PeriodWindow) {
  const raw = await prisma.booking.aggregateRaw({
    pipeline: [
      {
        $match: {
          ...matchWindow(branches, 'feeCollectedAt', w),
          feeType: { $in: ['ADVANCE', 'CHARGE'] },
        },
      },
      {
        $group: {
          _id: '$feeType',
          collected: {
            $sum: {
              $subtract: [
                '$feeAmount',
                {
                  $cond: [
                    { $ifNull: ['$feeReturnedAt', false] },
                    // Returned before Q-006: no amount recorded, all of it went back.
                    { $ifNull: ['$feeReturnedAmount', '$feeAmount'] },
                    0,
                  ],
                },
              ],
            },
          },
        },
      },
    ],
  });
  return feeRows.parse(raw);
}

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const monthFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
});

function rangeLabel(period: FinanceSummaryQuery['period'], w: PeriodWindow): string {
  const first = new Date(`${w.firstDay}T00:00:00Z`);
  if (period === 'day') return dayFormat.format(first);
  if (period === 'month') return monthFormat.format(first);
  return `${dayFormat.format(first)} – ${dayFormat.format(new Date(`${w.lastDay}T00:00:00Z`))}`;
}

/** Branch or all-branch statement for a business day, week or month (R-FIN-1..6). */
export async function financeSummary(
  ctx: RequestContext,
  query: FinanceSummaryQuery,
): Promise<FinanceSummaryDto> {
  const [branches, tenant] = await Promise.all([
    scopeBranches(ctx, query.branchId),
    prisma.tenant.findUnique({
      where: { id: requireTenantId(ctx) },
      select: { cutoffHour: true },
    }),
  ]);
  const cutoffHour = tenant?.cutoffHour ?? 4;
  const date = query.date ?? businessDateOf(new Date(), cutoffHour);
  const window = periodWindow(query.period, date, cutoffHour);
  const [orders, fees] = await Promise.all([
    orderTotals(branches, window),
    feeTotals(branches, window),
  ]);

  const paid = orders.filter((r) => r._id.status === 'PAID');
  const reversed = (status: 'VOIDED' | 'REFUNDED') => {
    const rows = orders.filter((r) => r._id.status === status);
    return { count: sumMinor(rows.map((r) => r.count)), total: sumMinor(rows.map((r) => r.total)) };
  };
  const grossPaidSales = sumMinor(paid.map((r) => r.total));
  const orderCount = sumMinor(paid.map((r) => r.count));
  const fee = (type: 'ADVANCE' | 'CHARGE') => fees.find((f) => f._id === type)?.collected ?? 0;

  return {
    range: {
      from: window.start,
      to: window.end,
      date,
      label: rangeLabel(query.period, window),
      cutoffHour,
    },
    branchScope: query.branchId,
    grossPaidSales,
    orderCount,
    averageOrderValue: orderCount === 0 ? 0 : Math.round(grossPaidSales / orderCount),
    paymentTotals: {
      CASH: sumMinor(paid.map((r) => r.CASH)),
      BKASH: sumMinor(paid.map((r) => r.BKASH)),
      NAGAD: sumMinor(paid.map((r) => r.NAGAD)),
      CARD: sumMinor(paid.map((r) => r.CARD)),
    },
    advanceCreditsApplied: sumMinor(paid.map((r) => r.credit)),
    voided: reversed('VOIDED'),
    refunded: reversed('REFUNDED'),
    bookingFees: {
      ADVANCE: fee('ADVANCE'),
      CHARGE: fee('CHARGE'),
      total: sumMinor([fee('ADVANCE'), fee('CHARGE')]),
    },
    perBranch:
      query.branchId === 'all'
        ? branches.map((b) => {
            const row = paid.find((r) => r._id.branchId === b.id);
            return {
              branchId: b.id,
              name: b.name,
              status: b.status,
              grossPaidSales: row?.total ?? 0,
              orderCount: row?.count ?? 0,
            };
          })
        : [],
  };
}
