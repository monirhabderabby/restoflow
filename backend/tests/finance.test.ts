import type { OrderStatus, PaymentMethod } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { businessDateOf } from '../src/lib/business-day.js';
import { prisma } from '../src/lib/prisma.js';
import { makeBranch, resetDb } from './helpers/db.js';
import { superAdminHeaders, tenantFixture, type Headers } from './helpers/session.js';

const app = createApp();
beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

const ACTOR = 'a'.repeat(24);
let seq = 0;

type Payments = [PaymentMethod, number][];
type OrderSeed = { at: string; payments: Payments; status?: OrderStatus; advanceCredit?: number };

/** A stored order at a chosen Dhaka time (checkout always stamps "now"). */
function seedOrder(branchId: string, o: OrderSeed) {
  seq += 1;
  const credit = o.advanceCredit ?? 0;
  const total = o.payments.reduce((n, [, amount]) => n + amount, credit);
  return prisma.order.create({
    data: {
      branchId,
      receiptSeq: seq,
      receiptNo: `T-${seq}`,
      status: o.status ?? 'PAID',
      items: [
        { menuItemId: ACTOR, name: 'Kacchi', unitPrice: total, quantity: 1, lineTotal: total },
      ],
      subtotal: total,
      total,
      advanceCredit: credit,
      idempotencyKey: `seed-${seq}`,
      payments: o.payments.map(([method, amount]) => ({ method, amount })),
      createdById: ACTOR,
      createdByName: 'Rina',
      createdAt: new Date(o.at),
    },
  });
}

async function seedFee(
  branchId: string,
  f: { at: string; type: 'ADVANCE' | 'CHARGE'; amount: number; returned?: number | null },
) {
  seq += 1;
  const table = await prisma.diningTable.create({
    data: { branchId, code: `S${seq}`, capacity: 4 },
  });
  const at = new Date(f.at);
  return prisma.booking.create({
    data: {
      branchId,
      tableId: table.id,
      customerName: 'Karim',
      customerPhone: '01711-000000',
      startAt: at,
      endAt: new Date(at.getTime() + 90 * 60 * 1000),
      feeType: f.type,
      feeAmount: f.amount,
      feeCollectedAt: at,
      ...(f.returned !== undefined ? { feeReturnedAt: at, feeReturnedAmount: f.returned } : {}),
      createdById: ACTOR,
    },
  });
}

const summary = (h: Headers, query: Record<string, string> = {}) =>
  request(app).get('/api/v1/finance/summary').set(h).query(query);

async function data(h: Headers, query: Record<string, string>) {
  const res = await summary(h, query);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.data;
}

describe('GET /finance/summary: business-day boundaries (R-FIN-1, R-FIN-2)', () => {
  it('a 12:30 am sale belongs to the day before with cutoff 4, to its own day with cutoff 0', async () => {
    const { admin, branchId, tenantId } = await tenantFixture(app);
    await seedOrder(branchId, { at: '2026-12-23T00:30:00+06:00', payments: [['CASH', 100]] });
    expect((await data(admin, { date: '2026-12-22' })).grossPaidSales).toBe(100);
    expect((await data(admin, { date: '2026-12-23' })).grossPaidSales).toBe(0);

    await prisma.tenant.update({ where: { id: tenantId }, data: { cutoffHour: 0 } });
    expect((await data(admin, { date: '2026-12-22' })).grossPaidSales).toBe(0);
    expect((await data(admin, { date: '2026-12-23' })).grossPaidSales).toBe(100);
  });

  it('exactly 04:00:00 starts the new day; the millisecond before is the old one', async () => {
    const { admin, branchId } = await tenantFixture(app);
    await seedOrder(branchId, { at: '2026-12-23T03:59:59.999+06:00', payments: [['CASH', 1]] });
    await seedOrder(branchId, { at: '2026-12-23T04:00:00.000+06:00', payments: [['CASH', 10]] });
    const d22 = await data(admin, { date: '2026-12-22' });
    expect(d22.grossPaidSales).toBe(1);
    expect(d22.range).toEqual({
      from: '2026-12-21T22:00:00.000Z',
      to: '2026-12-22T22:00:00.000Z',
      date: '2026-12-22',
      label: '22 Dec 2026',
      cutoffHour: 4,
    });
    expect((await data(admin, { date: '2026-12-23' })).grossPaidSales).toBe(10);
  });

  it('week runs Saturday to Friday; month from the 1st at the cutoff', async () => {
    const { admin, branchId } = await tenantFixture(app);
    const sales: [string, number][] = [
      ['2026-12-01T03:00:00+06:00', 1], // still November
      ['2026-12-01T04:00:00+06:00', 2],
      ['2026-12-19T03:00:00+06:00', 4], // still Friday 18
      ['2026-12-19T12:00:00+06:00', 8],
      ['2026-12-26T03:00:00+06:00', 16], // still Friday 25
      ['2026-12-26T04:00:00+06:00', 32],
      ['2027-01-01T03:59:00+06:00', 64], // still December
      ['2027-01-01T04:00:00+06:00', 128],
    ];
    for (const [at, n] of sales) await seedOrder(branchId, { at, payments: [['CASH', n]] });
    const week = await data(admin, { period: 'week', date: '2026-12-22' });
    expect(week.grossPaidSales).toBe(8 + 16);
    expect(week.range.label).toBe('19 Dec 2026 – 25 Dec 2026');
    const month = await data(admin, { period: 'month', date: '2026-12-22' });
    expect(month.grossPaidSales).toBe(2 + 4 + 8 + 16 + 32 + 64);
    expect(month.range.label).toBe('December 2026');
  });

  it('defaults: all branches, day, today’s business date', async () => {
    const { admin, branchId } = await tenantFixture(app);
    await seedOrder(branchId, { at: new Date().toISOString(), payments: [['CARD', 500]] });
    const d = await data(admin, {});
    expect(d).toMatchObject({ branchScope: 'all', grossPaidSales: 500 });
    expect(d.range.date).toBe(businessDateOf(new Date(), 4));
  });
});

describe('GET /finance/summary: figures (R-FIN-3..6)', () => {
  const at = '2026-12-22T20:00:00+06:00';
  const day = { date: '2026-12-22' };

  it('DC-4: split payments and advance credits reconcile with gross sales', async () => {
    const { admin, branchId } = await tenantFixture(app);
    await seedOrder(branchId, {
      at,
      payments: [
        ['CASH', 50000],
        ['BKASH', 40000],
      ],
    });
    await seedOrder(branchId, {
      at,
      payments: [
        ['NAGAD', 10001],
        ['CARD', 7],
      ],
    });
    await seedOrder(branchId, { at, payments: [['CASH', 25000]], advanceCredit: 20000 });
    await seedOrder(branchId, { at, payments: [], advanceCredit: 3000 });
    const d = await data(admin, day);
    expect(d.paymentTotals).toEqual({ CASH: 75000, BKASH: 40000, NAGAD: 10001, CARD: 7 });
    expect(d.advanceCreditsApplied).toBe(23000);
    expect(d.grossPaidSales).toBe(75000 + 40000 + 10001 + 7 + 23000);
    expect(d.orderCount).toBe(4);
    expect(d.averageOrderValue).toBe(Math.round(148008 / 4));
  });

  it('DC-6: a void and a refund leave paid sales and appear in their own totals, on the sale’s day', async () => {
    const f = await tenantFixture(app);
    const { admin, counter, branchId } = f;
    const keep = await seedOrder(branchId, { at, payments: [['CASH', 100]] });
    const v = await seedOrder(branchId, { at, payments: [['CASH', 250]] });
    const r = await seedOrder(branchId, { at, payments: [['BKASH', 400]] });
    expect(await data(admin, day)).toMatchObject({ grossPaidSales: 750, orderCount: 3 });

    // Reversed today, long after the sale: still reported on the sale's business day (Q-005).
    for (const [id, action] of [
      [v.id, 'void'],
      [r.id, 'refund'],
    ] as const) {
      const res = await request(app)
        .post(`/api/v1/orders/${id}/${action}`)
        .set(counter)
        .send({ reason: 'Mistake' });
      expect(res.status).toBe(200);
    }
    expect(await data(admin, day)).toMatchObject({
      grossPaidSales: keep.total,
      orderCount: 1,
      averageOrderValue: 100,
      paymentTotals: { CASH: 100, BKASH: 0, NAGAD: 0, CARD: 0 },
      voided: { count: 1, total: 250 },
      refunded: { count: 1, total: 400 },
    });
  });

  it('average rounds to whole poisha; no sales gives zeros', async () => {
    const { admin, branchId } = await tenantFixture(app);
    expect(await data(admin, day)).toMatchObject({
      grossPaidSales: 0,
      orderCount: 0,
      averageOrderValue: 0,
      paymentTotals: { CASH: 0, BKASH: 0, NAGAD: 0, CARD: 0 },
      advanceCreditsApplied: 0,
      voided: { count: 0, total: 0 },
      refunded: { count: 0, total: 0 },
      bookingFees: { ADVANCE: 0, CHARGE: 0, total: 0 },
    });
    for (const n of [100, 100, 101]) await seedOrder(branchId, { at, payments: [['CASH', n]] });
    expect((await data(admin, day)).averageOrderValue).toBe(100);
    await seedOrder(branchId, { at, payments: [['CASH', 101]] });
    expect((await data(admin, day)).averageOrderValue).toBe(101); // 100.5 rounds up
  });

  it('sums beyond 32 bits stay exact', async () => {
    const { admin, branchId } = await tenantFixture(app);
    for (let i = 0; i < 3; i += 1) {
      await seedOrder(branchId, { at, payments: [['CARD', 2_000_000_001]] });
    }
    const d = await data(admin, day);
    expect(d.grossPaidSales).toBe(6_000_000_003);
    expect(d.paymentTotals.CARD).toBe(6_000_000_003);
    expect(d.perBranch[0].grossPaidSales).toBe(6_000_000_003);
  });

  it('booking fees by type, on the day collected; returned money excluded, the kept 20 % counted', async () => {
    const { admin, branchId } = await tenantFixture(app);
    await seedFee(branchId, { at, type: 'ADVANCE', amount: 50000 });
    await seedFee(branchId, { at, type: 'CHARGE', amount: 20000 });
    await seedFee(branchId, { at, type: 'ADVANCE', amount: 10000, returned: 8000 }); // keeps 2000
    await seedFee(branchId, { at, type: 'CHARGE', amount: 7000, returned: 7000 });
    await seedFee(branchId, { at, type: 'ADVANCE', amount: 9000, returned: null }); // before Q-006
    await seedFee(branchId, { at: '2026-12-23T04:00:00+06:00', type: 'ADVANCE', amount: 1 });
    expect((await data(admin, day)).bookingFees).toEqual({
      ADVANCE: 52000,
      CHARGE: 20000,
      total: 72000,
    });
  });

  it('Q-006 end to end: a cancelled advance leaves only its 20 % in collected fees', async () => {
    const { admin, counter, branchId } = await tenantFixture(app);
    const table = await prisma.diningTable.create({ data: { branchId, code: 'T1', capacity: 4 } });
    const b = await request(app)
      .post(`/api/v1/branches/${branchId}/bookings`)
      .set(counter)
      .send({
        tableId: table.id,
        customerName: 'Karim',
        customerPhone: '01711-000000',
        startAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        fee: { type: 'ADVANCE', amount: 50000 },
      });
    expect(b.status).toBe(201);
    expect((await data(admin, {})).bookingFees.ADVANCE).toBe(50000);
    await request(app)
      .post(`/api/v1/bookings/${b.body.data.id}/cancel`)
      .set(counter)
      .send({ reason: 'Guest called' });
    expect((await data(admin, {})).bookingFees).toEqual({
      ADVANCE: 10000,
      CHARGE: 0,
      total: 10000,
    });
  });
});

describe('GET /finance/summary: scope and access', () => {
  const at = '2026-12-22T20:00:00+06:00';
  const date = '2026-12-22';

  it('all = sum of branches, archived included; one branch reports only itself', async () => {
    const f = await tenantFixture(app);
    const old = await makeBranch(f.tenantId, { name: 'Old town', status: 'ARCHIVED' });
    const quiet = await makeBranch(f.tenantId, { name: 'Quiet' });
    await seedOrder(f.branchId, { at, payments: [['CASH', 300]] });
    await seedOrder(old.id, { at, payments: [['CASH', 200]] });
    await seedOrder(old.id, { at, payments: [['CARD', 50]] });

    const all = await data(f.admin, { branchId: 'all', date });
    expect(all).toMatchObject({ grossPaidSales: 550, orderCount: 3 });
    expect(all.perBranch).toHaveLength(3);
    const sum = all.perBranch.reduce(
      (n: number, b: { grossPaidSales: number }) => n + b.grossPaidSales,
      0,
    );
    expect(sum).toBe(550);
    expect(all.perBranch).toContainEqual({
      branchId: old.id,
      name: 'Old town',
      status: 'ARCHIVED',
      grossPaidSales: 250,
      orderCount: 2,
    });
    expect(all.perBranch).toContainEqual(
      expect.objectContaining({ branchId: quiet.id, grossPaidSales: 0, orderCount: 0 }),
    );

    const one = await data(f.admin, { branchId: old.id, date });
    expect(one).toMatchObject({
      branchScope: old.id,
      grossPaidSales: 250,
      orderCount: 2,
      perBranch: [],
    });
  });

  it('never mixes tenants: another tenant’s sales are invisible and its branch is 404', async () => {
    const mine = await tenantFixture(app);
    const theirs = await tenantFixture(app);
    await seedOrder(theirs.branchId, { at, payments: [['CASH', 999]] });
    await seedFee(theirs.branchId, { at, type: 'CHARGE', amount: 999 });
    const d = await data(mine.admin, { date });
    expect(d.grossPaidSales).toBe(0);
    expect(d.bookingFees.total).toBe(0);
    expect(d.perBranch.map((b: { branchId: string }) => b.branchId)).toEqual([mine.branchId]);
    expect((await summary(mine.admin, { date, branchId: theirs.branchId })).status).toBe(404);
    expect((await summary(mine.admin, { date, branchId: 'f'.repeat(24) })).status).toBe(404);
  });

  it('COUNTER 403 (own branch too), SUPER_ADMIN 403, no token 401', async () => {
    const { counter, branchId, tenantId } = await tenantFixture(app);
    expect((await summary(counter)).status).toBe(403);
    expect((await summary(counter, { branchId })).status).toBe(403);
    expect((await summary(await superAdminHeaders(app))).status).toBe(403);
    expect((await summary({ 'X-Tenant-Id': tenantId })).status).toBe(401);
  });

  it('422 on a bad branch id, period or date, and on unknown parameters', async () => {
    const { admin } = await tenantFixture(app);
    const bad: Record<string, string>[] = [
      { branchId: 'nope' },
      { period: 'year' },
      { date: '22-12-2026' },
      { date: '2026-02-30' },
      { date: '0001-01-01' },
      { tenantId: ACTOR },
    ];
    for (const q of bad) expect((await summary(admin, q)).status, JSON.stringify(q)).toBe(422);
  });
});
