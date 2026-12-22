import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { PASSWORD, makeBranch, makeTenant, makeUser, resetDb } from './helpers/db.js';
import { loginHeaders, superAdminHeaders, tenantFixture, type Headers } from './helpers/session.js';

const app = createApp();
beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

const ordersOf = (branchId: string) => `/api/v1/branches/${branchId}/orders`;
const O = '/api/v1/orders';

async function makeItem(tenantId: string, name: string, basePrice: number, isActive = true) {
  return prisma.menuItem.create({
    data: { tenantId, name, category: 'Mains', basePrice, isActive },
  });
}

/** Tenant + branch + admin/counter sessions + two menu items (৳450.00 and ৳80.50). */
async function setup() {
  const f = await tenantFixture(app);
  const kacchi = await makeItem(f.tenantId, 'Kacchi', 45000);
  const borhani = await makeItem(f.tenantId, 'Borhani', 8050);
  return { ...f, kacchi, borhani };
}

const sell = (h: Headers, branchId: string, body: object, key?: string) => {
  const req = request(app).post(ordersOf(branchId)).set(h);
  if (key) req.set('Idempotency-Key', key);
  return req.send(body);
};

describe('POST /branches/:branchId/orders (checkout)', () => {
  it('computes lines, subtotal and total on the server and snapshots name + price', async () => {
    const { counter, branchId, kacchi, borhani } = await setup();
    // Kacchi x2 = 90000, Borhani x3 = 24150 -> 114150
    const res = await sell(counter, branchId, {
      items: [
        { menuItemId: kacchi.id, quantity: 2 },
        { menuItemId: borhani.id, quantity: 3 },
      ],
      payments: [{ method: 'CASH', amount: 114150 }],
      customerPhone: ' 01711-000000 ',
    });
    expect(res.status).toBe(201);
    const o = res.body.data;
    expect(o).toMatchObject({
      branchId,
      status: 'PAID',
      subtotal: 114150,
      total: 114150,
      advanceCredit: 0,
      bookingId: null,
      customerPhone: '01711-000000',
      payments: [{ method: 'CASH', amount: 114150 }],
      receiptSeq: 1,
    });
    expect(o.items).toEqual([
      { menuItemId: kacchi.id, name: 'Kacchi', unitPrice: 45000, quantity: 2, lineTotal: 90000 },
      { menuItemId: borhani.id, name: 'Borhani', unitPrice: 8050, quantity: 3, lineTotal: 24150 },
    ]);
    expect(o.receiptNo).toMatch(/^[A-Z]{2,5}-000001$/);
    expect(o.createdByName).toMatch(/^Counter /);
    expect(o).not.toHaveProperty('idempotencyKey');
  });

  it('merges the same item sent twice into one line', async () => {
    const { counter, branchId, borhani } = await setup();
    const res = await sell(counter, branchId, {
      items: [
        { menuItemId: borhani.id, quantity: 1 },
        { menuItemId: borhani.id, quantity: 2 },
      ],
      payments: [{ method: 'CASH', amount: 24150 }],
    });
    expect(res.status).toBe(201);
    expect(res.body.data.items).toEqual([
      expect.objectContaining({ quantity: 3, lineTotal: 24150 }),
    ]);
  });

  it('customer phone is optional: absent, empty and null all store null', async () => {
    const { counter, branchId, borhani } = await setup();
    const base = {
      items: [{ menuItemId: borhani.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 8050 }],
    };
    for (const extra of [
      {},
      { customerPhone: '' },
      { customerPhone: '   ' },
      { customerPhone: null },
    ]) {
      const res = await sell(counter, branchId, { ...base, ...extra });
      expect(res.status, JSON.stringify(extra)).toBe(201);
      expect(res.body.data.customerPhone).toBeNull();
    }
  });

  it('accepts every payment method and an exact CASH + BKASH split', async () => {
    const { counter, branchId, kacchi } = await setup();
    const line = [{ menuItemId: kacchi.id, quantity: 1 }];
    for (const method of ['CASH', 'BKASH', 'NAGAD', 'CARD']) {
      const res = await sell(counter, branchId, {
        items: line,
        payments: [{ method, amount: 45000 }],
      });
      expect(res.status, method).toBe(201);
    }
    const split = await sell(counter, branchId, {
      items: line,
      payments: [
        { method: 'CASH', amount: 20000 },
        { method: 'BKASH', amount: 25000 },
      ],
    });
    expect(split.status).toBe(201);
    expect(split.body.data.payments).toEqual([
      { method: 'CASH', amount: 20000 },
      { method: 'BKASH', amount: 25000 },
    ]);
  });

  it('422 PAYMENT_MISMATCH on under- and over-payment; nothing saved, no number used', async () => {
    const { counter, branchId, kacchi } = await setup();
    const items = [{ menuItemId: kacchi.id, quantity: 1 }];
    for (const amount of [44999, 45001]) {
      const res = await sell(counter, branchId, { items, payments: [{ method: 'CASH', amount }] });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('PAYMENT_MISMATCH');
      expect(res.body.error.details[0].message).toBe(`Expected 45000, received ${amount}`);
    }
    expect(await prisma.order.count()).toBe(0);
    const ok = await sell(counter, branchId, {
      items,
      payments: [{ method: 'CASH', amount: 45000 }],
    });
    expect(ok.body.data.receiptSeq).toBe(1);
  });

  it('422 validation: zero/negative/float amounts, bad quantities, client prices, unknown keys', async () => {
    const { counter, branchId, kacchi } = await setup();
    const item = { menuItemId: kacchi.id, quantity: 1 };
    const pay = { method: 'CASH', amount: 45000 };
    const bad: object[] = [
      { items: [item], payments: [{ method: 'CASH', amount: 0 }] },
      { items: [item], payments: [{ method: 'CASH', amount: -45000 }] },
      { items: [item], payments: [{ method: 'CASH', amount: 450.5 }] },
      { items: [item], payments: [{ method: 'CHEQUE', amount: 45000 }] },
      { items: [item], payments: [] },
      { items: [item], payments: [pay, pay] },
      { items: [], payments: [pay] },
      { items: [{ ...item, quantity: 0 }], payments: [pay] },
      { items: [{ ...item, quantity: 1.5 }], payments: [pay] },
      { items: [{ ...item, quantity: 1000 }], payments: [pay] },
      { items: [{ ...item, unitPrice: 1 }], payments: [pay] },
      { items: [item], payments: [pay], total: 1 },
      { items: [item], payments: [pay], status: 'VOIDED' },
      { items: [item], payments: [pay], customerPhone: 'call me' },
      { items: [{ menuItemId: 'nope', quantity: 1 }], payments: [pay] },
    ];
    for (const body of bad) {
      const res = await sell(counter, branchId, body);
      expect(res.status, JSON.stringify(body)).toBe(422);
    }
    const merged = await sell(counter, branchId, {
      items: [
        { ...item, quantity: 600 },
        { ...item, quantity: 400 },
      ],
      payments: [pay],
    });
    expect(merged.status).toBe(422);
    expect(await prisma.order.count()).toBe(0);
  });

  it('422 ITEM_INACTIVE for a switched-off item; 404 for an unknown or other-tenant item', async () => {
    const { counter, branchId, kacchi, tenantId } = await setup();
    const off = await makeItem(tenantId, 'Firni', 12000, false);
    const res = await sell(counter, branchId, {
      items: [
        { menuItemId: kacchi.id, quantity: 1 },
        { menuItemId: off.id, quantity: 1 },
      ],
      payments: [{ method: 'CASH', amount: 57000 }],
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('ITEM_INACTIVE');
    expect(res.body.error.details[0].message).toContain('Firni');

    const otherTenant = await makeTenant();
    const foreign = await makeItem(otherTenant.id, 'Foreign', 100);
    for (const id of [foreign.id, '0123456789abcdef01234567']) {
      const r = await sell(counter, branchId, {
        items: [{ menuItemId: id, quantity: 1 }],
        payments: [{ method: 'CASH', amount: 100 }],
      });
      expect(r.status).toBe(404);
    }
  });

  it('409 BRANCH_ARCHIVED on an archived branch', async () => {
    const { counter, branchId, kacchi } = await setup();
    await prisma.branch.update({
      where: { id: branchId },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });
    const res = await sell(counter, branchId, {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 45000 }],
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BRANCH_ARCHIVED');
  });

  it('bookingId: unknown booking is 404 until bookings exist (T09 hook)', async () => {
    const { counter, branchId, kacchi } = await setup();
    const res = await sell(counter, branchId, {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 45000 }],
      bookingId: '0123456789abcdef01234567',
    });
    expect(res.status).toBe(404);
    expect(await prisma.order.count()).toBe(0);
  });

  it('roles: COUNTER of another branch 403, ADMIN 403, SUPER_ADMIN 403, other tenant 404, no token 401', async () => {
    const { counter, admin, branchId, tenantId, kacchi } = await setup();
    const body = {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 45000 }],
    };
    const other = await makeBranch(tenantId);
    expect((await sell(counter, other.id, body)).status).toBe(403);
    expect((await sell(admin, branchId, body)).status).toBe(403);
    expect((await sell(await superAdminHeaders(app), branchId, body)).status).toBe(403);
    const foreign = await tenantFixture(app);
    expect((await sell(foreign.counter, branchId, body)).status).toBe(404);
    expect((await request(app).post(ordersOf(branchId)).send(body)).status).toBe(401);
    expect(await prisma.order.count()).toBe(0);
  });
});

describe('snapshots (DC-3, R-ST-4)', () => {
  it('DC-3: a later price change, rename or switch-off leaves the old order unchanged', async () => {
    const { counter, admin, branchId, kacchi } = await setup();
    const sale = await sell(counter, branchId, {
      items: [{ menuItemId: kacchi.id, quantity: 2 }],
      payments: [{ method: 'CASH', amount: 90000 }],
    });
    const patch = await request(app)
      .patch(`/api/v1/menu-items/${kacchi.id}`)
      .set(admin)
      .send({ basePrice: 99900, name: 'Kacchi Special', isActive: false });
    expect(patch.status).toBe(200);
    const again = await request(app).get(`${O}/${sale.body.data.id}`).set(counter);
    expect(again.status).toBe(200);
    expect(again.body.data.items).toEqual([
      { menuItemId: kacchi.id, name: 'Kacchi', unitPrice: 45000, quantity: 2, lineTotal: 90000 },
    ]);
    expect(again.body.data.total).toBe(90000);
  });

  it('R-ST-4: transferring the cashier keeps the old order on its branch and creator', async () => {
    const tenant = await makeTenant();
    const gulshan = await makeBranch(tenant.id, { name: 'Gulshan', address: 'Gulshan 2' });
    const banani = await makeBranch(tenant.id, { name: 'Banani' });
    const adminUser = await makeUser('ADMIN', { tenantId: tenant.id });
    const cashier = await makeUser('COUNTER', { tenantId: tenant.id, branchId: gulshan.id });
    const admin = await loginHeaders(app, adminUser.email, PASSWORD, tenant.id);
    const counter = await loginHeaders(app, cashier.email, PASSWORD, tenant.id);
    const item = await makeItem(tenant.id, 'Tea', 2000);

    const sale = await sell(counter, gulshan.id, {
      items: [{ menuItemId: item.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 2000 }],
    });
    expect(sale.status).toBe(201);
    const profile = await prisma.staffProfile.findFirstOrThrow({ where: { userId: cashier.id } });
    const originalName = profile.name;
    expect(
      (
        await request(app)
          .post(`/api/v1/staff/${profile.id}/transfer`)
          .set(admin)
          .send({ toBranchId: banani.id })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .patch(`/api/v1/staff/${profile.id}`)
          .set(admin)
          .send({ name: 'Renamed Cashier' })
      ).status,
    ).toBe(200);

    const old = await request(app).get(`${O}/${sale.body.data.id}`).set(admin);
    expect(old.status).toBe(200);
    expect(old.body.data).toMatchObject({
      branchId: gulshan.id,
      createdById: cashier.id,
      createdByName: originalName,
      branch: { id: gulshan.id, name: 'Gulshan', address: 'Gulshan 2' },
    });
    // The cashier now works at Banani: Gulshan's orders are out of reach, new sales land in Banani.
    expect((await request(app).get(`${O}/${sale.body.data.id}`).set(counter)).status).toBe(403);
    const next = await sell(counter, banani.id, {
      items: [{ menuItemId: item.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 2000 }],
    });
    expect(next.status).toBe(201);
    expect(next.body.data).toMatchObject({
      branchId: banani.id,
      createdByName: 'Renamed Cashier',
      receiptSeq: 1,
    });
  });
});

describe('receipt numbers', () => {
  it('50 parallel checkouts get 50 unique consecutive numbers', async () => {
    const { counter, branchId, borhani } = await setup();
    const body = {
      items: [{ menuItemId: borhani.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 8050 }],
    };
    const results = await Promise.all(
      Array.from({ length: 50 }, () => sell(counter, branchId, body)),
    );
    expect(results.map((r) => r.status)).toEqual(Array(50).fill(201));
    const seqs = results.map((r) => r.body.data.receiptSeq as number).sort((a, b) => a - b);
    expect(seqs).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    expect(new Set(results.map((r) => r.body.data.receiptNo)).size).toBe(50);
    expect((await prisma.receiptCounter.findUniqueOrThrow({ where: { branchId } })).seq).toBe(50);
  }, 120_000);

  it('each branch has its own sequence with its own prefix; numbers pad to 6 and grow past', async () => {
    const tenant = await makeTenant();
    const gul = await makeBranch(tenant.id, { receiptPrefix: 'GUL' });
    const ban = await makeBranch(tenant.id, { receiptPrefix: 'BAN' });
    const cg = await loginHeaders(
      app,
      (await makeUser('COUNTER', { tenantId: tenant.id, branchId: gul.id })).email,
      PASSWORD,
      tenant.id,
    );
    const cb = await loginHeaders(
      app,
      (await makeUser('COUNTER', { tenantId: tenant.id, branchId: ban.id })).email,
      PASSWORD,
      tenant.id,
    );
    const item = await makeItem(tenant.id, 'Tea', 2000);
    const body = {
      items: [{ menuItemId: item.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 2000 }],
    };

    expect((await sell(cg, gul.id, body)).body.data.receiptNo).toBe('GUL-000001');
    expect((await sell(cg, gul.id, body)).body.data.receiptNo).toBe('GUL-000002');
    expect((await sell(cb, ban.id, body)).body.data.receiptNo).toBe('BAN-000001');
    await prisma.receiptCounter.update({ where: { branchId: ban.id }, data: { seq: 999_999 } });
    expect((await sell(cb, ban.id, body)).body.data.receiptNo).toBe('BAN-1000000');
  });
});

describe('idempotency', () => {
  it('a replay with the same Idempotency-Key returns the same order (200) without a new number', async () => {
    const { counter, branchId, kacchi } = await setup();
    const body = {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 45000 }],
    };
    const first = await sell(counter, branchId, body, 'checkout-abc-123');
    const again = await sell(counter, branchId, body, 'checkout-abc-123');
    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect(again.body.data.id).toBe(first.body.data.id);
    const parallel = await Promise.all(
      [1, 2, 3].map(() => sell(counter, branchId, body, 'double-tap-456')),
    );
    expect(new Set(parallel.map((r) => r.body.data.id)).size).toBe(1);
    expect(await prisma.order.count()).toBe(2);
    expect((await sell(counter, branchId, body)).body.data.receiptSeq).toBe(3);
  });

  it('requests without a key never collide; a malformed key is 422', async () => {
    const { counter, branchId, kacchi } = await setup();
    const body = {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 45000 }],
    };
    expect((await sell(counter, branchId, body)).status).toBe(201);
    expect((await sell(counter, branchId, body)).status).toBe(201);
    expect((await sell(counter, branchId, body, 'bad key!')).status).toBe(422);
  });
});

describe('POST /orders/search', () => {
  const search = (h: Headers, body: object = {}) =>
    request(app).post(`${O}/search`).set(h).send(body);
  const ids = (res: { body: { data: { id: string }[] } }) => res.body.data.map((o) => o.id);

  it('lists newest first with paging and status / receipt / phone / date filters', async () => {
    const { counter, branchId, borhani } = await setup();
    const make = (customerPhone?: string) =>
      sell(counter, branchId, {
        items: [{ menuItemId: borhani.id, quantity: 1 }],
        payments: [{ method: 'CASH', amount: 8050 }],
        ...(customerPhone ? { customerPhone } : {}),
      });
    const a = await make('01711000001');
    await make();
    const c = await make('01999888777');
    await request(app)
      .post(`${O}/${a.body.data.id}/void`)
      .set(counter)
      .send({ reason: 'Wrong table' });

    const all = await search(counter);
    expect(all.status).toBe(200);
    expect(all.body.data.map((o: { receiptSeq: number }) => o.receiptSeq)).toEqual([3, 2, 1]);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 20, total: 3 });
    expect(
      (await search(counter, { page: 2, pageSize: 2 })).body.data.map(
        (o: { receiptSeq: number }) => o.receiptSeq,
      ),
    ).toEqual([1]);
    expect(ids(await search(counter, { status: 'VOIDED' }))).toEqual([a.body.data.id]);
    expect(ids(await search(counter, { q: '888777' }))).toEqual([c.body.data.id]);
    expect(ids(await search(counter, { q: String(c.body.data.receiptNo).toLowerCase() }))).toEqual([
      c.body.data.id,
    ]);
    const future = new Date(Date.now() + 60_000).toISOString();
    expect((await search(counter, { from: future })).body.meta.total).toBe(0);
    expect((await search(counter, { to: future })).body.meta.total).toBe(3);
    for (const bad of [
      { from: 'yesterday' },
      { sort: 'asc' },
      { page: '2' },
      { pageSize: 101 },
      { branchId: 'x' },
    ]) {
      expect((await search(counter, bad)).status, JSON.stringify(bad)).toBe(422);
    }
  });

  it('counter: own branch by default; another branch 403; other tenant branch 404', async () => {
    const { counter, branchId, tenantId, borhani } = await setup();
    await sell(counter, branchId, {
      items: [{ menuItemId: borhani.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 8050 }],
    });
    expect((await search(counter, { branchId })).body.meta.total).toBe(1);
    const other = await makeBranch(tenantId);
    expect((await search(counter, { branchId: other.id })).status).toBe(403);
    const foreign = await tenantFixture(app);
    expect((await search(counter, { branchId: foreign.branchId })).status).toBe(404);
    expect((await search(foreign.counter)).body.meta.total).toBe(0);
  });

  it('admin (read-only, for refunds): all branches of the tenant or one; never another tenant', async () => {
    const { admin, counter, branchId, tenantId, borhani } = await setup();
    const other = await makeBranch(tenantId);
    const otherCounter = await loginHeaders(
      app,
      (await makeUser('COUNTER', { tenantId, branchId: other.id })).email,
      PASSWORD,
      tenantId,
    );
    const body = {
      items: [{ menuItemId: borhani.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 8050 }],
    };
    await sell(counter, branchId, body);
    await sell(otherCounter, other.id, body);
    const foreign = await tenantFixture(app);
    const foreignItem = await makeItem(foreign.tenantId, 'Tea', 2000);
    await sell(foreign.counter, foreign.branchId, {
      items: [{ menuItemId: foreignItem.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 2000 }],
    });

    expect((await search(admin)).body.meta.total).toBe(2);
    expect(
      (await search(admin, { branchId: other.id })).body.data.map(
        (o: { branchId: string }) => o.branchId,
      ),
    ).toEqual([other.id]);
    expect((await search(admin, { branchId: foreign.branchId })).status).toBe(404);
    expect((await search(await superAdminHeaders(app))).status).toBe(403);
    expect((await request(app).post(`${O}/search`).send({})).status).toBe(401);
  });

  it('the old GET list route is gone (phones must not travel in URLs)', async () => {
    const { counter, branchId } = await setup();
    expect(
      (
        await request(app)
          .get(`${ordersOf(branchId)}?q=01711000001`)
          .set(counter)
      ).status,
    ).toBe(404);
  });

  it('GET /orders/:id: counter own branch, admin any branch, other tenant 404, other-branch counter 403', async () => {
    const { admin, counter, branchId, tenantId, kacchi } = await setup();
    const sale = await sell(counter, branchId, {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 45000 }],
    });
    const id = sale.body.data.id as string;
    const own = await request(app).get(`${O}/${id}`).set(counter);
    expect(own.status).toBe(200);
    expect(own.body.data.branch).toMatchObject({
      id: branchId,
      name: expect.any(String),
      address: expect.any(String),
    });
    expect((await request(app).get(`${O}/${id}`).set(admin)).status).toBe(200);
    const otherBranch = await makeBranch(tenantId);
    const otherCounter = await loginHeaders(
      app,
      (await makeUser('COUNTER', { tenantId, branchId: otherBranch.id })).email,
      PASSWORD,
      tenantId,
    );
    expect((await request(app).get(`${O}/${id}`).set(otherCounter)).status).toBe(403);
    const foreign = await tenantFixture(app);
    expect((await request(app).get(`${O}/${id}`).set(foreign.admin)).status).toBe(404);
    expect(
      (
        await request(app)
          .get(`${O}/${id}`)
          .set(await superAdminHeaders(app))
      ).status,
    ).toBe(403);
    expect((await request(app).get(`${O}/not-an-id`).set(counter)).status).toBe(404);
  });
});

describe('void / refund', () => {
  async function paidOrder() {
    const s = await setup();
    const sale = await sell(s.counter, s.branchId, {
      items: [{ menuItemId: s.kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 45000 }],
    });
    return { ...s, id: sale.body.data.id as string };
  }

  it('counter voids with a reason; stores reason, actor and time; terminal afterwards', async () => {
    const { counter, id } = await paidOrder();
    const res = await request(app)
      .post(`${O}/${id}/void`)
      .set(counter)
      .send({ reason: '  Wrong items punched  ' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      status: 'VOIDED',
      statusReason: 'Wrong items punched',
      statusChangedById: expect.any(String),
    });
    expect(res.body.data.statusChangedAt).toEqual(expect.any(String));
    for (const action of ['void', 'refund']) {
      const again = await request(app)
        .post(`${O}/${id}/${action}`)
        .set(counter)
        .send({ reason: 'Again please' });
      expect(again.status, action).toBe(409);
      expect(again.body.error.code).toBe('INVALID_TRANSITION');
    }
  });

  it('counter refunds; a refunded order cannot be voided', async () => {
    const { counter, id } = await paidOrder();
    expect(
      (await request(app).post(`${O}/${id}/refund`).set(counter).send({ reason: 'Cold food' })).body
        .data.status,
    ).toBe('REFUNDED');
    expect(
      (await request(app).post(`${O}/${id}/void`).set(counter).send({ reason: 'Cold food' }))
        .status,
    ).toBe(409);
  });

  it('a reason is required (3+ characters after trimming); unknown keys rejected', async () => {
    const { counter, id } = await paidOrder();
    for (const body of [
      {},
      { reason: '' },
      { reason: '  ab ' },
      { reason: 'x'.repeat(301) },
      { reason: 'Fine reason', status: 'PAID' },
    ]) {
      expect(
        (await request(app).post(`${O}/${id}/void`).set(counter).send(body)).status,
        JSON.stringify(body),
      ).toBe(422);
    }
    expect((await prisma.order.findUniqueOrThrow({ where: { id } })).status).toBe('PAID');
  });

  it('two simultaneous voids: exactly one wins', async () => {
    const { counter, id } = await paidOrder();
    const results = await Promise.all(
      [1, 2, 3].map(() =>
        request(app).post(`${O}/${id}/void`).set(counter).send({ reason: 'Double tap' }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
  });

  it('Q-005: ADMIN refunds any branch (archived included) at any time, but cannot void', async () => {
    const { admin, counter, id, branchId } = await paidOrder();
    expect(
      (await request(app).post(`${O}/${id}/void`).set(admin).send({ reason: 'Not allowed' }))
        .status,
    ).toBe(403);
    await prisma.order.update({
      where: { id },
      data: { createdAt: new Date('2025-01-01T10:00:00Z') },
    });
    await prisma.branch.update({
      where: { id: branchId },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });
    const res = await request(app)
      .post(`${O}/${id}/refund`)
      .set(admin)
      .send({ reason: 'Customer complaint' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('REFUNDED');
    expect((await request(app).get(`${O}/${id}`).set(counter)).body.data.status).toBe('REFUNDED');
  });

  it('cross-branch counter 403, other tenant 404, super admin 403, no token 401', async () => {
    const { tenantId, id } = await paidOrder();
    const otherBranch = await makeBranch(tenantId);
    const otherCounter = await loginHeaders(
      app,
      (await makeUser('COUNTER', { tenantId, branchId: otherBranch.id })).email,
      PASSWORD,
      tenantId,
    );
    const foreign = await tenantFixture(app);
    const sa = await superAdminHeaders(app);
    for (const action of ['void', 'refund']) {
      const url = `${O}/${id}/${action}`;
      const body = { reason: 'Some reason' };
      expect((await request(app).post(url).set(otherCounter).send(body)).status, action).toBe(403);
      expect((await request(app).post(url).set(foreign.counter).send(body)).status, action).toBe(
        404,
      );
      expect((await request(app).post(url).set(sa).send(body)).status, action).toBe(403);
      expect((await request(app).post(url).send(body)).status, action).toBe(401);
    }
    expect(
      (
        await request(app)
          .post(`${O}/${id}/refund`)
          .set(foreign.admin)
          .send({ reason: 'Some reason' })
      ).status,
    ).toBe(404);
    expect((await prisma.order.findUniqueOrThrow({ where: { id } })).status).toBe('PAID');
  });

  it('no route edits or deletes an order', async () => {
    const { admin, counter, id } = await paidOrder();
    for (const h of [admin, counter]) {
      expect((await request(app).delete(`${O}/${id}`).set(h)).status).toBe(404);
      expect((await request(app).patch(`${O}/${id}`).set(h).send({ total: 1 })).status).toBe(404);
      expect((await request(app).put(`${O}/${id}`).set(h).send({ total: 1 })).status).toBe(404);
    }
    expect(await prisma.order.count()).toBe(1);
  });
});
