import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { businessDayWindow } from '../src/lib/business-day.js';
import { prisma } from '../src/lib/prisma.js';
import { PASSWORD, makeBranch, makeTenant, makeUser, resetDb } from './helpers/db.js';
import { loginHeaders, superAdminHeaders, tenantFixture, type Headers } from './helpers/session.js';

const app = createApp();
beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

const DAY = 24 * 60 * 60 * 1000;
/** Dhaka calendar date `offsetDays` from today, as YYYY-MM-DD. */
const dhakaDate = (offsetDays: number): string =>
  new Date(Date.now() + 6 * 60 * 60 * 1000 + offsetDays * DAY).toISOString().slice(0, 10);
/** Dhaka wall-clock time on a day (tomorrow by default), as ISO with offset. */
const at = (time: string, offsetDays = 1): string => `${dhakaDate(offsetDays)}T${time}:00+06:00`;
const iso = (s: string): string => new Date(s).toISOString();

const bookingsOf = (branchId: string) => `/api/v1/branches/${branchId}/bookings`;
const B = '/api/v1/bookings';

const makeTable = (branchId: string, code: string, isActive = true) =>
  prisma.diningTable.create({ data: { branchId, code, capacity: 4, isActive } });

async function setup() {
  const f = await tenantFixture(app);
  const t1 = await makeTable(f.branchId, 'T1');
  const t2 = await makeTable(f.branchId, 'T2');
  return { ...f, t1, t2 };
}

const guest = { customerName: 'Karim', customerPhone: '01711-000000' };

const book = (h: Headers, branchId: string, body: object) =>
  request(app).post(bookingsOf(branchId)).set(h).send(body);

describe('POST /branches/:branchId/bookings', () => {
  it('creates a booking: default 90 minutes, table code, no fee', async () => {
    const { counter, branchId, t1 } = await setup();
    const res = await book(counter, branchId, { ...guest, tableId: t1.id, startAt: at('19:00') });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      branchId,
      tableId: t1.id,
      tableCode: 'T1',
      customerName: 'Karim',
      customerPhone: '01711-000000',
      partySize: null,
      status: 'BOOKED',
      fee: null,
      notes: null,
      advanceAppliedTo: null,
      startAt: iso(at('19:00')),
      endAt: iso(at('20:30')),
    });
  });

  it('records a fee (type + amount) with feeCollectedAt, keeps an explicit end time', async () => {
    const { counter, branchId, t1 } = await setup();
    const res = await book(counter, branchId, {
      ...guest,
      tableId: t1.id,
      partySize: 6,
      startAt: at('12:00'),
      endAt: at('14:00'),
      fee: { type: 'ADVANCE', amount: 50000 },
      notes: '  Birthday  ',
    });
    expect(res.status).toBe(201);
    const b = res.body.data;
    expect(b.endAt).toBe(iso(at('14:00')));
    expect(b.partySize).toBe(6);
    expect(b.notes).toBe('Birthday');
    expect(b.fee).toMatchObject({ type: 'ADVANCE', amount: 50000, returnedAt: null });
    expect(new Date(b.fee.collectedAt).getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it('DC-5 overlap matrix on one table (existing 19:00–20:30)', async () => {
    const { counter, branchId, t1, t2 } = await setup();
    const first = await book(counter, branchId, { ...guest, tableId: t1.id, startAt: at('19:00') });
    expect(first.status).toBe(201);
    const cases: [string, string, string, number][] = [
      ['identical', '19:00', '20:30', 409],
      ['inside', '19:30', '20:00', 409],
      ['enclosing', '18:00', '21:00', 409],
      ['overlaps the start', '18:30', '19:30', 409],
      ['overlaps the end', '20:00', '21:00', 409],
      ['before', '17:00', '18:00', 201],
    ];
    for (const [name, start, end, status] of cases) {
      const res = await book(counter, branchId, {
        ...guest,
        tableId: t1.id,
        startAt: at(start),
        endAt: at(end),
      });
      expect(res.status, name).toBe(status);
      if (status === 409) {
        expect(res.body.error.code).toBe('BOOKING_CONFLICT');
        expect(res.body.error.details[0]).toMatchObject({ path: 'startAt' });
        expect(res.body.error.message).toMatch(/^Table T1 is booked .*7:00 pm – 8:30 pm$/);
      }
    }
    // Back-to-back is allowed on both sides: 18:00–19:00 and 20:30–22:00.
    const touching: [string, string][] = [
      ['18:00', '19:00'],
      ['20:30', '22:00'],
    ];
    for (const [start, end] of touching) {
      const res = await book(counter, branchId, {
        ...guest,
        tableId: t1.id,
        startAt: at(start),
        endAt: at(end),
      });
      expect(res.status, `${start}-${end}`).toBe(201);
    }
    // Another table at the same time is free.
    const other = await book(counter, branchId, { ...guest, tableId: t2.id, startAt: at('19:00') });
    expect(other.status).toBe(201);
    expect(await prisma.booking.count({ where: { tableId: t1.id } })).toBe(4);
  });

  it('cancelled and completed bookings free the table; seated still blocks', async () => {
    const { counter, branchId, t1 } = await setup();
    const slot = { ...guest, tableId: t1.id, startAt: at('19:00') };
    const a = (await book(counter, branchId, slot)).body.data;
    await request(app).post(`${B}/${a.id}/cancel`).set(counter).send({ reason: 'Guest called' });
    const b = (await book(counter, branchId, slot)).body.data;
    expect(b.status).toBe('BOOKED');
    await request(app).post(`${B}/${b.id}/seat`).set(counter);
    const blocked = await book(counter, branchId, slot);
    expect(blocked.status).toBe(409);
    await request(app).post(`${B}/${b.id}/complete`).set(counter);
    const c = await book(counter, branchId, slot);
    expect(c.status).toBe(201);
  });

  it('DC-5 concurrency: 20 parallel creates for one slot → exactly 1 success, 19 BOOKING_CONFLICT', async () => {
    const { counter, branchId, t1 } = await setup();
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        book(counter, branchId, { ...guest, tableId: t1.id, startAt: at('19:00') }),
      ),
    );
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(19);
    for (const r of results.filter((x) => x.status === 409)) {
      expect(r.body.error.code).toBe('BOOKING_CONFLICT');
    }
    expect(await prisma.booking.count()).toBe(1);
  });

  it('422: invalid windows, missing guest details, bad fee, unknown keys', async () => {
    const { counter, branchId, t1 } = await setup();
    const ok = { ...guest, tableId: t1.id, startAt: at('19:00') };
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const bad: object[] = [
      { ...ok, endAt: at('19:00') },
      { ...ok, endAt: at('18:00') },
      { ...ok, endAt: at('19:00', 2) }, // 24 h
      { ...ok, startAt: twoHoursAgo },
      { ...ok, startAt: '2026-12-22T19:00:00' }, // no offset
      { ...ok, startAt: at('19:00', 400) },
      { ...ok, customerName: '  ' },
      { ...ok, customerPhone: undefined },
      { ...ok, customerPhone: 'call me' },
      { ...ok, partySize: 0 },
      { ...ok, fee: { type: 'ADVANCE', amount: 0 } },
      { ...ok, fee: { type: 'ADVANCE', amount: 10.5 } },
      { ...ok, fee: { type: 'ADVANCE' } },
      { ...ok, fee: { amount: 5000 } },
      { ...ok, fee: { type: 'DEPOSIT', amount: 5000 } },
      { ...ok, status: 'SEATED' },
      { ...ok, tableId: 'nope' },
    ];
    for (const body of bad) {
      const res = await book(counter, branchId, body);
      expect(res.status, JSON.stringify(body)).toBe(422);
    }
    expect(await prisma.booking.count()).toBe(0);
  });

  it('accepts a start a couple of minutes ago (5 minute grace)', async () => {
    const { counter, branchId, t1 } = await setup();
    const res = await book(counter, branchId, {
      ...guest,
      tableId: t1.id,
      startAt: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
    });
    expect(res.status).toBe(201);
  });

  it('table rules: inactive table 422, another branch’s or tenant’s table 404', async () => {
    const { counter, branchId, tenantId } = await setup();
    const off = await makeTable(branchId, 'T9', false);
    const inactive = await book(counter, branchId, {
      ...guest,
      tableId: off.id,
      startAt: at('19:00'),
    });
    expect(inactive.status).toBe(422);
    expect(inactive.body.error.details[0].path).toBe('tableId');

    const otherBranch = await makeBranch(tenantId);
    const foreignTable = await makeTable(otherBranch.id, 'X1');
    const cross = await book(counter, branchId, {
      ...guest,
      tableId: foreignTable.id,
      startAt: at('19:00'),
    });
    expect(cross.status).toBe(404);

    const otherTenant = await makeTenant();
    const tb = await makeBranch(otherTenant.id);
    const tenantTable = await makeTable(tb.id, 'Z1');
    const foreign = await book(counter, branchId, {
      ...guest,
      tableId: tenantTable.id,
      startAt: at('19:00'),
    });
    expect(foreign.status).toBe(404);
  });

  it('archived branch: 409 BRANCH_ARCHIVED on create and reschedule; existing bookings can still be cancelled', async () => {
    const { counter, branchId, t1 } = await setup();
    const b = (await book(counter, branchId, { ...guest, tableId: t1.id, startAt: at('19:00') }))
      .body.data;
    await prisma.branch.update({
      where: { id: branchId },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });
    const res = await book(counter, branchId, { ...guest, tableId: t1.id, startAt: at('12:00') });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BRANCH_ARCHIVED');
    const patch = await request(app)
      .patch(`${B}/${b.id}`)
      .set(counter)
      .send({ startAt: at('20:00') });
    expect(patch.status).toBe(409);
    expect(patch.body.error.code).toBe('BRANCH_ARCHIVED');
    const cancel = await request(app)
      .post(`${B}/${b.id}/cancel`)
      .set(counter)
      .send({ reason: 'Closed' });
    expect(cancel.status).toBe(200);
  });
});

describe('transitions (R-BK-4, A-05, Q-004)', () => {
  async function booked(withFee = true) {
    const f = await setup();
    const res = await book(f.counter, f.branchId, {
      ...guest,
      tableId: f.t1.id,
      startAt: at('19:00'),
      ...(withFee ? { fee: { type: 'CHARGE', amount: 20000 } } : {}),
    });
    return { ...f, id: res.body.data.id as string };
  }
  const post = (h: Headers, path: string, body?: object) =>
    request(app).post(`${B}/${path}`).set(h).send(body);

  it('BOOKED → SEATED → COMPLETED with timestamps', async () => {
    const { counter, id } = await booked();
    const seated = await post(counter, `${id}/seat`);
    expect(seated.status).toBe(200);
    expect(seated.body.data.status).toBe('SEATED');
    expect(seated.body.data.seatedAt).toBeTruthy();
    const done = await post(counter, `${id}/complete`);
    expect(done.status).toBe(200);
    expect(done.body.data).toMatchObject({ status: 'COMPLETED' });
    expect(done.body.data.completedAt).toBeTruthy();
  });

  it('cancel: BOOKED → CANCELLED with reason; the fee is always returned (Q-004)', async () => {
    const { counter, id } = await booked();
    const res = await post(counter, `${id}/cancel`, { reason: '  Guest called off  ' });
    expect(res.status).toBe(200);
    const b = res.body.data;
    expect(b).toMatchObject({ status: 'CANCELLED', cancelReason: 'Guest called off' });
    expect(b.fee.returnedAt).toBeTruthy();
    expect(b.cancelledAt).toBe(b.fee.returnedAt);
  });

  it('Q-006: cancelling an ADVANCE returns 80 % and keeps 20 % (half up); a CHARGE goes back in full', async () => {
    const { counter, branchId, t1 } = await setup();
    const cases = [
      ['ADVANCE', 50000, 40000, 10000],
      ['ADVANCE', 12, 10, 2], // 2.4 → 2
      ['ADVANCE', 13, 10, 3], // 2.6 → 3
      ['ADVANCE', 1, 1, 0],
      ['CHARGE', 20000, 20000, 0],
    ] as const;
    for (const [type, amount, returned, kept] of cases) {
      const b = (
        await book(counter, branchId, {
          ...guest,
          tableId: t1.id,
          startAt: at('19:00'),
          fee: { type, amount },
        })
      ).body.data;
      expect(b.fee.refund, `${type} ${amount} preview`).toEqual({ returned, kept });
      const res = await post(counter, `${b.id}/cancel`, { reason: 'Guest called' });
      expect(res.body.data.fee).toMatchObject({ amount, refund: { returned, kept } });
      const row = await prisma.booking.findUniqueOrThrow({ where: { id: b.id } });
      expect(row.feeReturnedAmount).toBe(returned);
    }
  });

  it('cancel without a fee leaves fee null', async () => {
    const { counter, id } = await booked(false);
    const res = await post(counter, `${id}/cancel`, { reason: 'No show' });
    expect(res.body.data.fee).toBeNull();
    expect(res.body.data.status).toBe('CANCELLED');
  });

  it('invalid transitions → 409 INVALID_TRANSITION; cancel needs a reason (422)', async () => {
    const { counter, id } = await booked();
    expect((await post(counter, `${id}/cancel`, {})).status).toBe(422);
    expect((await post(counter, `${id}/cancel`, { reason: 'x' })).status).toBe(422);
    const complete = await post(counter, `${id}/complete`);
    expect(complete.status).toBe(409);
    expect(complete.body.error.code).toBe('INVALID_TRANSITION');
    await post(counter, `${id}/seat`);
    expect((await post(counter, `${id}/seat`)).status).toBe(409);
    expect((await post(counter, `${id}/cancel`, { reason: 'Changed mind' })).status).toBe(409); // A-05
    await post(counter, `${id}/complete`);
    expect((await post(counter, `${id}/complete`)).status).toBe(409);
    expect((await post(counter, `${id}/cancel`, { reason: 'Too late' })).status).toBe(409);
  });

  it('simultaneous seat + cancel: exactly one wins', async () => {
    const { counter, id } = await booked();
    const [a, b] = await Promise.all([
      post(counter, `${id}/seat`),
      post(counter, `${id}/cancel`, { reason: 'Guest left' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
  });
});

describe('PATCH /bookings/:id (reschedule)', () => {
  it('moves within its own window (self excluded), keeps length when only start changes', async () => {
    const { counter, branchId, t1 } = await setup();
    const b = (await book(counter, branchId, { ...guest, tableId: t1.id, startAt: at('19:00') }))
      .body.data;
    const res = await request(app)
      .patch(`${B}/${b.id}`)
      .set(counter)
      .send({ startAt: at('19:30') });
    expect(res.status).toBe(200);
    expect(res.body.data.startAt).toBe(iso(at('19:30')));
    expect(res.body.data.endAt).toBe(iso(at('21:00')));
  });

  it('conflicts with another booking → 409; can move to a free table; fixes guest details', async () => {
    const { counter, branchId, t1, t2 } = await setup();
    await book(counter, branchId, { ...guest, tableId: t1.id, startAt: at('19:00') });
    const b = (await book(counter, branchId, { ...guest, tableId: t1.id, startAt: at('21:00') }))
      .body.data;
    const clash = await request(app)
      .patch(`${B}/${b.id}`)
      .set(counter)
      .send({ startAt: at('20:00') });
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('BOOKING_CONFLICT');
    const moved = await request(app)
      .patch(`${B}/${b.id}`)
      .set(counter)
      .send({ startAt: at('20:00'), tableId: t2.id, customerName: 'Karim Uddin', partySize: 3 });
    expect(moved.status).toBe(200);
    expect(moved.body.data).toMatchObject({
      tableCode: 'T2',
      customerName: 'Karim Uddin',
      partySize: 3,
    });
    const notes = await request(app)
      .patch(`${B}/${b.id}`)
      .set(counter)
      .send({ notes: 'Window seat' });
    expect(notes.body.data.notes).toBe('Window seat');
  });

  it('only while BOOKED; fee is not editable; empty body 422', async () => {
    const { counter, branchId, t1 } = await setup();
    const b = (await book(counter, branchId, { ...guest, tableId: t1.id, startAt: at('19:00') }))
      .body.data;
    expect((await request(app).patch(`${B}/${b.id}`).set(counter).send({})).status).toBe(422);
    const fee = await request(app)
      .patch(`${B}/${b.id}`)
      .set(counter)
      .send({ fee: { type: 'ADVANCE', amount: 1 } });
    expect(fee.status).toBe(422);
    await request(app).post(`${B}/${b.id}/seat`).set(counter);
    const late = await request(app).patch(`${B}/${b.id}`).set(counter).send({ notes: 'x' });
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('INVALID_TRANSITION');
  });

  it('parallel reschedules of two bookings into the same free slot → one wins', async () => {
    const { counter, branchId, t1 } = await setup();
    const a = (await book(counter, branchId, { ...guest, tableId: t1.id, startAt: at('12:00') }))
      .body.data;
    const b = (await book(counter, branchId, { ...guest, tableId: t1.id, startAt: at('15:00') }))
      .body.data;
    const [r1, r2] = await Promise.all([
      request(app)
        .patch(`${B}/${a.id}`)
        .set(counter)
        .send({ startAt: at('19:00') }),
      request(app)
        .patch(`${B}/${b.id}`)
        .set(counter)
        .send({ startAt: at('19:00') }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
  });
});

describe('GET /branches/:branchId/bookings (day list)', () => {
  it('lists bookings overlapping the business day (cutoff 4 am), ordered by start; filters by status and table', async () => {
    const { counter, branchId, t1, t2 } = await setup();
    const mk = async (tableId: string, startAt: string, endAt?: string) =>
      (await book(counter, branchId, { ...guest, tableId, startAt, ...(endAt ? { endAt } : {}) }))
        .body.data as { id: string };
    const late = await mk(t1.id, at('01:00', 2), at('02:30', 2)); // after midnight → still day 1
    const dinner = await mk(t2.id, at('19:00'));
    const lunch = await mk(t1.id, at('12:00'));
    await mk(t1.id, at('05:00', 2)); // next business day
    await mk(t1.id, at('12:00', 3));

    const res = await request(app)
      .get(`${bookingsOf(branchId)}?date=${dhakaDate(1)}`)
      .set(counter);
    expect(res.status).toBe(200);
    expect(res.body.data.map((b: { id: string }) => b.id)).toEqual([lunch.id, dinner.id, late.id]);

    await request(app).post(`${B}/${dinner.id}/seat`).set(counter);
    const seated = await request(app)
      .get(`${bookingsOf(branchId)}?date=${dhakaDate(1)}&status=SEATED`)
      .set(counter);
    expect(seated.body.data.map((b: { id: string }) => b.id)).toEqual([dinner.id]);
    const table = await request(app)
      .get(`${bookingsOf(branchId)}?date=${dhakaDate(1)}&tableId=${t1.id}`)
      .set(counter);
    expect(table.body.data).toHaveLength(2);
  });

  it('422 without a valid date or with unknown params', async () => {
    const { counter, branchId } = await setup();
    for (const qs of [
      '',
      '?date=22-12-2026',
      `?date=${dhakaDate(1)}&page=2`,
      `?date=${dhakaDate(1)}&status=GONE`,
    ]) {
      const res = await request(app)
        .get(`${bookingsOf(branchId)}${qs}`)
        .set(counter);
      expect(res.status, qs).toBe(422);
    }
  });
});

describe('roles and scope (R-ROLE-3, A-08)', () => {
  it('ADMIN 403, SUPER_ADMIN 403, COUNTER of another branch 403, other tenant 404, no token 401', async () => {
    const { counter, admin, branchId, tenantId, t1 } = await setup();
    const b = (await book(counter, branchId, { ...guest, tableId: t1.id, startAt: at('19:00') }))
      .body.data;
    const body = { ...guest, tableId: t1.id, startAt: at('12:00') };
    const list = `${bookingsOf(branchId)}?date=${dhakaDate(1)}`;

    const sa = await superAdminHeaders(app);
    for (const h of [admin, sa]) {
      expect((await book(h, branchId, body)).status).toBe(403);
      expect((await request(app).get(list).set(h)).status).toBe(403);
      expect((await request(app).get(`${B}/${b.id}`).set(h)).status).toBe(403);
      expect((await request(app).post(`${B}/${b.id}/seat`).set(h)).status).toBe(403);
    }

    const otherBranch = await makeBranch(tenantId);
    const u = await makeUser('COUNTER', { tenantId, branchId: otherBranch.id });
    const other = await loginHeaders(app, u.email, PASSWORD, tenantId);
    expect((await book(other, branchId, body)).status).toBe(403);
    expect((await request(app).get(list).set(other)).status).toBe(403);
    expect((await request(app).get(`${B}/${b.id}`).set(other)).status).toBe(403);
    expect((await request(app).patch(`${B}/${b.id}`).set(other).send({ notes: 'x' })).status).toBe(
      403,
    );
    expect((await request(app).post(`${B}/${b.id}/seat`).set(other)).status).toBe(403);
    expect(
      (await request(app).post(`${B}/${b.id}/cancel`).set(other).send({ reason: 'abc' })).status,
    ).toBe(403);

    const t = await makeTenant();
    const tb = await makeBranch(t.id);
    const tu = await makeUser('COUNTER', { tenantId: t.id, branchId: tb.id });
    const foreign = await loginHeaders(app, tu.email, PASSWORD, t.id);
    expect((await book(foreign, branchId, body)).status).toBe(404);
    expect((await request(app).get(`${B}/${b.id}`).set(foreign)).status).toBe(404);
    expect((await request(app).post(`${B}/${b.id}/seat`).set(foreign)).status).toBe(404);

    expect((await request(app).get(list)).status).toBe(401);
    expect((await request(app).get(`${B}/0123456789abcdef01234567`).set(counter)).status).toBe(404);
    expect((await request(app).delete(`${B}/${b.id}`).set(counter)).status).toBe(404);
    expect((await prisma.booking.findUnique({ where: { id: b.id } }))?.status).toBe('BOOKED');
  });
});

describe('advance credit at checkout (Q-001, R-BK-3)', () => {
  async function seatedWithFee(type: 'ADVANCE' | 'CHARGE', amount: number, seat = true) {
    const f = await setup();
    const kacchi = await prisma.menuItem.create({
      data: { tenantId: f.tenantId, name: 'Kacchi', category: 'Mains', basePrice: 45000 },
    });
    const b = (
      await book(f.counter, f.branchId, {
        ...guest,
        tableId: f.t1.id,
        startAt: at('19:00'),
        fee: { type, amount },
      })
    ).body.data;
    if (seat) await request(app).post(`${B}/${b.id}/seat`).set(f.counter);
    return { ...f, kacchi, bookingId: b.id as string };
  }
  const sell = (h: Headers, branchId: string, body: object) =>
    request(app).post(`/api/v1/branches/${branchId}/orders`).set(h).send(body);

  it('ADVANCE ৳200 on a ৳900 bill: payments cover ৳700, order records the credit', async () => {
    const { counter, branchId, kacchi, bookingId } = await seatedWithFee('ADVANCE', 20000);
    const items = [{ menuItemId: kacchi.id, quantity: 2 }];
    const full = await sell(counter, branchId, {
      items,
      payments: [{ method: 'CASH', amount: 90000 }],
      bookingId,
    });
    expect(full.status).toBe(422);
    expect(full.body.error.code).toBe('PAYMENT_MISMATCH');

    const res = await sell(counter, branchId, {
      items,
      payments: [{ method: 'BKASH', amount: 70000 }],
      bookingId,
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ total: 90000, advanceCredit: 20000, bookingId });
    const b = await request(app).get(`${B}/${bookingId}`).set(counter);
    expect(b.body.data.advanceAppliedTo).toEqual({
      orderId: res.body.data.id,
      receiptNo: res.body.data.receiptNo,
    });
    expect(b.body.data.status).toBe('SEATED'); // completion stays explicit
  });

  it('credit is capped at the total; a fully covered bill needs no payment', async () => {
    const { counter, branchId, kacchi, bookingId } = await seatedWithFee('ADVANCE', 100000);
    const res = await sell(counter, branchId, {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [],
      bookingId,
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ total: 45000, advanceCredit: 45000, payments: [] });
  });

  it('an empty payment list without an advance is still rejected', async () => {
    const { counter, branchId, kacchi } = await seatedWithFee('ADVANCE', 100000);
    const res = await sell(counter, branchId, {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [],
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('PAYMENT_MISMATCH');
  });

  it('CHARGE gives no credit; a not-yet-seated booking cannot be used (422)', async () => {
    const charge = await seatedWithFee('CHARGE', 20000);
    const res = await sell(charge.counter, charge.branchId, {
      items: [{ menuItemId: charge.kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 25000 }],
      bookingId: charge.bookingId,
    });
    expect(res.status).toBe(422);
    expect(res.body.error.details[0].path).toBe('bookingId');

    await resetDb();
    const booked = await seatedWithFee('ADVANCE', 20000, false);
    const r2 = await sell(booked.counter, booked.branchId, {
      items: [{ menuItemId: booked.kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 25000 }],
      bookingId: booked.bookingId,
    });
    expect(r2.status).toBe(422);
    expect(await prisma.order.count()).toBe(0);
  });

  it('an advance is used once; voiding that order frees it again', async () => {
    const { counter, branchId, kacchi, bookingId } = await seatedWithFee('ADVANCE', 20000);
    const body = {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 25000 }],
      bookingId,
    };
    const first = await sell(counter, branchId, body);
    expect(first.status).toBe(201);
    const again = await sell(counter, branchId, body);
    expect(again.status).toBe(409);
    expect(again.body.error.message).toContain(first.body.data.receiptNo);

    await request(app)
      .post(`/api/v1/orders/${first.body.data.id}/void`)
      .set(counter)
      .send({ reason: 'Wrong table' });
    expect((await sell(counter, branchId, body)).status).toBe(201);
  });

  it('Q-006: refunding the order returns 80 % of the advance and uses it up', async () => {
    const { counter, branchId, kacchi, bookingId } = await seatedWithFee('ADVANCE', 20000);
    const body = {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 25000 }],
      bookingId,
    };
    const first = await sell(counter, branchId, body);
    expect(first.body.data.advanceRefund).toEqual({ returned: 16000, kept: 4000 });
    const refund = await request(app)
      .post(`/api/v1/orders/${first.body.data.id}/refund`)
      .set(counter)
      .send({ reason: 'Cold food' });
    expect(refund.status).toBe(200);
    expect(refund.body.data).toMatchObject({
      status: 'REFUNDED',
      advanceRefund: { returned: 16000, kept: 4000 },
    });

    const b = (await request(app).get(`${B}/${bookingId}`).set(counter)).body.data;
    expect(b.fee.returnedAt).toBe(refund.body.data.statusChangedAt);
    expect(b.fee.refund).toEqual({ returned: 16000, kept: 4000 });
    expect(b.advanceAppliedTo).toBeNull();

    const again = await sell(counter, branchId, body);
    expect(again.status).toBe(422);
    expect(again.body.error.message).toContain('already given back');
    expect(await prisma.order.count()).toBe(1);
  });

  it('Q-006: with an advance larger than the bill, the split covers the whole advance', async () => {
    const { counter, branchId, kacchi, bookingId } = await seatedWithFee('ADVANCE', 100000);
    const sale = await sell(counter, branchId, {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [],
      bookingId,
    });
    const res = await request(app)
      .post(`/api/v1/orders/${sale.body.data.id}/refund`)
      .set(counter)
      .send({ reason: 'Cold food' });
    expect(res.body.data.advanceRefund).toEqual({ returned: 80000, kept: 20000 });
  });

  it('Q-006: a void returns nothing; refund racing a re-checkout never lets the advance be reused', async () => {
    const { counter, branchId, kacchi, bookingId } = await seatedWithFee('ADVANCE', 20000);
    const body = {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 25000 }],
      bookingId,
    };
    const first = await sell(counter, branchId, body);
    const voided = await request(app)
      .post(`/api/v1/orders/${first.body.data.id}/void`)
      .set(counter)
      .send({ reason: 'Wrong table' });
    expect(voided.body.data.advanceRefund).toBeNull();
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    expect(row.feeReturnedAt).toBeNull();

    const second = await sell(counter, branchId, body);
    expect(second.status).toBe(201);
    const [refund, ...sales] = await Promise.all([
      request(app)
        .post(`/api/v1/orders/${second.body.data.id}/refund`)
        .set(counter)
        .send({ reason: 'Cold food' }),
      ...Array.from({ length: 5 }, () => sell(counter, branchId, body)),
    ]);
    expect(refund.status).toBe(200);
    for (const s of sales) expect([409, 422]).toContain(s.status);
    expect(await prisma.order.count({ where: { bookingId, status: 'PAID' } })).toBe(0);
  });

  it('two parallel checkouts with the same advance → one 201, one 409', async () => {
    const { counter, branchId, kacchi, bookingId } = await seatedWithFee('ADVANCE', 20000);
    const body = {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 25000 }],
      bookingId,
    };
    const results = await Promise.all([
      sell(counter, branchId, body),
      sell(counter, branchId, body),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.order.count({ where: { bookingId } })).toBe(1);
  });

  it('a booking of another branch is not found (404)', async () => {
    const { tenantId, kacchi, bookingId } = await seatedWithFee('ADVANCE', 20000);
    const otherBranch = await makeBranch(tenantId);
    const u = await makeUser('COUNTER', { tenantId, branchId: otherBranch.id });
    const other = await loginHeaders(app, u.email, PASSWORD, tenantId);
    const res = await sell(other, otherBranch.id, {
      items: [{ menuItemId: kacchi.id, quantity: 1 }],
      payments: [{ method: 'CASH', amount: 25000 }],
      bookingId,
    });
    expect(res.status).toBe(404);
  });
});

describe('businessDayWindow', () => {
  it('runs from the cutoff hour in Dhaka time for 24 hours', () => {
    const w = businessDayWindow('2026-12-22', 4);
    expect(w.start.toISOString()).toBe('2026-12-21T22:00:00.000Z'); // 04:00 +06:00
    expect(w.end.toISOString()).toBe('2026-12-22T22:00:00.000Z');
    expect(businessDayWindow('2026-12-22', 0).start.toISOString()).toBe('2026-12-21T18:00:00.000Z');
    expect(() => businessDayWindow('nope', 4)).toThrow(RangeError);
  });
});
