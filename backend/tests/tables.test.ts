import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { makeBranch, resetDb } from './helpers/db.js';
import { superAdminHeaders, tenantFixture, type Headers } from './helpers/session.js';

const app = createApp();
beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

const tablesOf = (branchId: string) => `/api/v1/branches/${branchId}/tables`;
const T = '/api/v1/tables';
const add = (h: Headers, branchId: string, body: object) =>
  request(app).post(tablesOf(branchId)).set(h).send(body);

describe('POST /branches/:branchId/tables', () => {
  it('admin creates tables; code upper-cased; listed in natural order (T2 before T10)', async () => {
    const { admin, branchId } = await tenantFixture(app);
    for (const code of ['t10', 'T2', ' T1 ']) {
      expect((await add(admin, branchId, { code, capacity: 4 })).status, code).toBe(201);
    }
    const list = await request(app).get(tablesOf(branchId)).set(admin);
    expect(list.status).toBe(200);
    expect(list.body.data.map((t: { code: string }) => t.code)).toEqual(['T1', 'T2', 'T10']);
    expect(list.body.data[0]).toMatchObject({ branchId, capacity: 4, isActive: true });
  });

  it('acceptance: two branches can both own "T1"; a duplicate in one branch is 409', async () => {
    const { admin, branchId, tenantId } = await tenantFixture(app);
    const other = await makeBranch(tenantId);
    expect((await add(admin, branchId, { code: 'T1', capacity: 4 })).status).toBe(201);
    expect((await add(admin, other.id, { code: 'T1', capacity: 2 })).status).toBe(201);
    const dup = await add(admin, branchId, { code: 't1', capacity: 6 });
    expect(dup.status).toBe(409);
    expect(dup.body.error.details).toEqual([{ path: 'code', message: expect.any(String) }]);
  });

  it('422 for bad seats or codes and unknown keys', async () => {
    const { admin, branchId } = await tenantFixture(app);
    const bad: object[] = [
      { code: 'T1', capacity: 0 },
      { code: 'T1', capacity: 1.5 },
      { code: 'T1', capacity: 51 },
      { code: 'T1', capacity: '4' },
      { code: '', capacity: 4 },
      { code: 'TABLE-NUMBER-1', capacity: 4 },
      { code: 'T#1', capacity: 4 },
      { code: 'T1', capacity: 4, branchId },
      { code: 'T1', capacity: 4, isActive: false },
      { capacity: 4 },
    ];
    for (const body of bad) {
      const res = await add(admin, branchId, body);
      expect(res.status, JSON.stringify(body)).toBe(422);
    }
    expect(await prisma.diningTable.count()).toBe(0);
  });

  it('archived branch: no new tables (409 BRANCH_ARCHIVED) but its tables stay readable', async () => {
    const { admin, tenantId } = await tenantFixture(app);
    const b = await makeBranch(tenantId);
    await add(admin, b.id, { code: 'T1', capacity: 4 });
    await prisma.branch.update({
      where: { id: b.id },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });
    const res = await add(admin, b.id, { code: 'T2', capacity: 4 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BRANCH_ARCHIVED');
    expect((await request(app).get(tablesOf(b.id)).set(admin)).body.data).toHaveLength(1);
  });
});

describe('COUNTER scope', () => {
  it('acceptance: counter lists and creates in its own branch only; edits only its own tables', async () => {
    const { admin, counter, branchId, tenantId } = await tenantFixture(app);
    const other = await makeBranch(tenantId);
    const otherTable = (await add(admin, other.id, { code: 'T1', capacity: 4 })).body.data.id;

    expect((await add(counter, branchId, { code: 'T1', capacity: 4 })).status).toBe(201);
    expect((await request(app).get(tablesOf(branchId)).set(counter)).status).toBe(200);

    expect((await add(counter, other.id, { code: 'T9', capacity: 4 })).status).toBe(403);
    expect((await request(app).get(tablesOf(other.id)).set(counter)).status).toBe(403);
    expect(
      (await request(app).patch(`${T}/${otherTable}`).set(counter).send({ capacity: 8 })).status,
    ).toBe(403);
    expect(await prisma.diningTable.count({ where: { branchId: other.id } })).toBe(1);
  });
});

describe('PATCH /tables/:id', () => {
  it('edits code, seats and active flag; duplicate code 409; branchId/empty body 422', async () => {
    const { admin, counter, branchId } = await tenantFixture(app);
    const id = (await add(admin, branchId, { code: 'T1', capacity: 4 })).body.data.id;
    await add(admin, branchId, { code: 'T2', capacity: 2 });

    const res = await request(app)
      .patch(`${T}/${id}`)
      .set(counter)
      .send({ code: 'patio-1', capacity: 6, isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ code: 'PATIO-1', capacity: 6, isActive: false });

    expect((await request(app).patch(`${T}/${id}`).set(admin).send({ code: 't2' })).status).toBe(
      409,
    );
    for (const body of [{}, { branchId }, { capacity: 0 }]) {
      expect(
        (await request(app).patch(`${T}/${id}`).set(admin).send(body)).status,
        JSON.stringify(body),
      ).toBe(422);
    }
  });

  it('other tenant / unknown / malformed -> 404; there is no DELETE', async () => {
    const a = await tenantFixture(app);
    const b = await tenantFixture(app);
    const theirs = (await add(b.admin, b.branchId, { code: 'T1', capacity: 4 })).body.data.id;
    for (const id of [theirs, 'a'.repeat(24), 'nope']) {
      expect(
        (await request(app).patch(`${T}/${id}`).set(a.admin).send({ capacity: 2 })).status,
        id,
      ).toBe(404);
    }
    expect((await request(app).get(tablesOf(b.branchId)).set(a.admin)).status).toBe(404);
    expect((await add(a.admin, b.branchId, { code: 'X1', capacity: 2 })).status).toBe(404);
    expect((await request(app).delete(`${T}/${theirs}`).set(b.admin)).status).toBe(404);
    expect(await prisma.diningTable.count()).toBe(1);
  });
});

describe('authorization', () => {
  it('401 anonymous; SUPER_ADMIN 403', async () => {
    const { admin, branchId } = await tenantFixture(app);
    const id = (await add(admin, branchId, { code: 'T1', capacity: 4 })).body.data.id;
    const sa = await superAdminHeaders(app);
    expect((await request(app).get(tablesOf(branchId))).status).toBe(401);
    expect((await request(app).patch(`${T}/${id}`).send({ capacity: 2 })).status).toBe(401);
    expect((await request(app).get(tablesOf(branchId)).set(sa)).status).toBe(403);
    expect((await add(sa, branchId, { code: 'T5', capacity: 2 })).status).toBe(403);
    expect((await request(app).patch(`${T}/${id}`).set(sa).send({ capacity: 2 })).status).toBe(403);
  });
});
