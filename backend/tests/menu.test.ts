import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { resetDb } from './helpers/db.js';
import { superAdminHeaders, tenantFixture, type Headers } from './helpers/session.js';

const app = createApp();
beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

const M = '/api/v1/menu-items';
const item = (over: Record<string, unknown> = {}) => ({
  name: 'Kacchi Biryani',
  category: 'Rice',
  basePrice: 45000,
  ...over,
});
const create = (h: Headers, body: object) => request(app).post(M).set(h).send(body);

describe('POST /menu-items', () => {
  it('creates an item; trims text; price stays integer poisha', async () => {
    const { admin, tenantId } = await tenantFixture(app);
    const res = await create(admin, item({ name: '  Kacchi Biryani ', category: ' Rice ' }));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      name: 'Kacchi Biryani',
      category: 'Rice',
      basePrice: 45000,
      isActive: true,
    });
    const stored = await prisma.menuItem.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(stored).toMatchObject({ tenantId, basePrice: 45000 });
  });

  it('reuses the existing spelling of a category ("rice" joins "Rice")', async () => {
    const { admin } = await tenantFixture(app);
    await create(admin, item());
    const res = await create(admin, item({ name: 'Morog Polao', category: 'RICE' }));
    expect(res.body.data.category).toBe('Rice');
  });

  it('422 for non-integer, negative, string, too-high or missing prices and unknown keys', async () => {
    const { admin } = await tenantFixture(app);
    const bad: object[] = [
      item({ basePrice: 120.5 }),
      item({ basePrice: -1 }),
      item({ basePrice: '45000' }),
      item({ basePrice: 100_000_001 }),
      { name: 'Tea', category: 'Drinks' },
      item({ tenantId: 'x' }),
      item({ isActive: false }),
      item({ name: 'x' }),
      item({ category: '' }),
    ];
    for (const body of bad) {
      const res = await create(admin, body);
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await prisma.menuItem.count()).toBe(0);
    expect((await create(admin, item({ basePrice: 0 }))).status).toBe(201);
  });

  it('409 on same name in same category (ignoring case); other category or tenant is fine', async () => {
    const a = await tenantFixture(app);
    const b = await tenantFixture(app);
    expect((await create(a.admin, item())).status).toBe(201);
    const dup = await create(a.admin, item({ name: 'KACCHI biryani', category: 'rice' }));
    expect(dup.status).toBe(409);
    expect(dup.body.error.details).toEqual([{ path: 'name', message: expect.any(String) }]);
    expect((await create(a.admin, item({ category: 'Specials' }))).status).toBe(201);
    expect((await create(b.admin, item())).status).toBe(201);
  });
});

describe('GET /menu-items and /menu-items/categories', () => {
  it('acceptance: 3 categories; an item switched off disappears from the counter list only', async () => {
    const { admin, counter } = await tenantFixture(app);
    const ids: Record<string, string> = {};
    for (const [name, category, price] of [
      ['Kacchi Biryani', 'Rice', 45000],
      ['Morog Polao', 'Rice', 32000],
      ['Borhani', 'Drinks', 8000],
      ['Firni', 'Dessert', 6000],
    ] as const) {
      ids[name] = (await create(admin, { name, category, basePrice: price })).body.data.id;
    }
    const off = await request(app).patch(`${M}/${ids.Firni}`).set(admin).send({ isActive: false });
    expect(off.body.data.isActive).toBe(false);

    const adminList = await request(app).get(M).set(admin);
    expect(adminList.body.data.map((i: { name: string }) => i.name)).toEqual([
      'Firni',
      'Borhani',
      'Kacchi Biryani',
      'Morog Polao',
    ]);
    const counterList = await request(app).get(M).set(counter);
    expect(counterList.status).toBe(200);
    expect(counterList.body.data.map((i: { name: string }) => i.name)).toEqual([
      'Borhani',
      'Kacchi Biryani',
      'Morog Polao',
    ]);
    // Counter can't ask for hidden items: the server forces active=true.
    const sneaky = await request(app).get(`${M}?active=false`).set(counter);
    expect(sneaky.body.data.every((i: { isActive: boolean }) => i.isActive)).toBe(true);

    expect((await request(app).get(`${M}/categories`).set(admin)).body.data).toEqual([
      'Dessert',
      'Drinks',
      'Rice',
    ]);
    expect((await request(app).get(`${M}/categories`).set(counter)).body.data).toEqual([
      'Drinks',
      'Rice',
    ]);
  });

  it('admin filters by active and category (case-insensitive); tenants are isolated', async () => {
    const a = await tenantFixture(app);
    const b = await tenantFixture(app);
    await create(a.admin, item());
    const tea = await create(a.admin, item({ name: 'Tea', category: 'Drinks', basePrice: 2000 }));
    await request(app).patch(`${M}/${tea.body.data.id}`).set(a.admin).send({ isActive: false });
    await create(b.admin, item({ name: 'Foreign dish' }));

    const inactive = await request(app).get(`${M}?active=false`).set(a.admin);
    expect(inactive.body.data.map((i: { name: string }) => i.name)).toEqual(['Tea']);
    const rice = await request(app).get(`${M}?category=rice`).set(a.admin);
    expect(rice.body.data.map((i: { name: string }) => i.name)).toEqual(['Kacchi Biryani']);
    expect((await request(app).get(M).set(a.admin)).body.data).toHaveLength(2);
    for (const q of ['active=yes', 'foo=1']) {
      expect((await request(app).get(`${M}?${q}`).set(a.admin)).status, q).toBe(422);
    }
  });
});

describe('PATCH /menu-items/:id', () => {
  it('edits name, category and price; empty or unknown fields 422; duplicates 409', async () => {
    const { admin } = await tenantFixture(app);
    const id = (await create(admin, item())).body.data.id;
    await create(admin, item({ name: 'Morog Polao' }));
    const res = await request(app)
      .patch(`${M}/${id}`)
      .set(admin)
      .send({ basePrice: 48000, name: 'Kacchi (Full)' });
    expect(res.body.data).toMatchObject({
      basePrice: 48000,
      name: 'Kacchi (Full)',
      category: 'Rice',
    });
    expect(
      (await request(app).patch(`${M}/${id}`).set(admin).send({ name: 'morog polao' })).status,
    ).toBe(409);
    for (const body of [{}, { tenantId: 'x' }, { basePrice: 1.5 }, { isActive: 'no' }]) {
      expect(
        (await request(app).patch(`${M}/${id}`).set(admin).send(body)).status,
        JSON.stringify(body),
      ).toBe(422);
    }
  });

  it('other tenant / unknown / malformed id -> 404', async () => {
    const a = await tenantFixture(app);
    const b = await tenantFixture(app);
    const theirs = (await create(b.admin, item())).body.data.id;
    for (const id of [theirs, 'a'.repeat(24), 'nope']) {
      expect(
        (await request(app).patch(`${M}/${id}`).set(a.admin).send({ basePrice: 1 })).status,
        id,
      ).toBe(404);
    }
    expect((await prisma.menuItem.findUniqueOrThrow({ where: { id: theirs } })).basePrice).toBe(
      45000,
    );
  });
});

describe('authorization', () => {
  it('401 anonymous; COUNTER cannot write (403); SUPER_ADMIN gets nothing (403)', async () => {
    const { admin, counter } = await tenantFixture(app);
    const id = (await create(admin, item())).body.data.id;
    const sa = await superAdminHeaders(app);
    expect((await request(app).get(M)).status).toBe(401);
    expect((await create(counter, item({ name: 'Counter dish' }))).status).toBe(403);
    expect(
      (await request(app).patch(`${M}/${id}`).set(counter).send({ isActive: false })).status,
    ).toBe(403);
    expect((await request(app).get(M).set(sa)).status).toBe(403);
    expect((await request(app).get(`${M}/categories`).set(sa)).status).toBe(403);
    expect((await create(sa, item({ name: 'SA dish' }))).status).toBe(403);
    expect((await prisma.menuItem.findUniqueOrThrow({ where: { id } })).isActive).toBe(true);
  });
});
