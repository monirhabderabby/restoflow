import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { RequestContext } from '../src/lib/context.js';
import { AppError } from '../src/lib/errors.js';
import { prisma } from '../src/lib/prisma.js';
import {
  assertBranchActive,
  getBranch,
  listBranches,
} from '../src/modules/branches/branches.service.js';
import { PASSWORD, makeBranch, makeTenant, makeUser, resetDb } from './helpers/db.js';

const app = createApp();
beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

type Session = { headers: Record<string, string>; tenantId: string };

async function sessionFor(
  role: 'ADMIN' | 'COUNTER',
  tenantId: string,
  branchId?: string,
): Promise<Session> {
  const user = await makeUser(role, { tenantId, branchId });
  const res = await request(app)
    .post('/api/v1/auth/login')
    .set('X-Tenant-Id', tenantId)
    .send({ email: user.email, password: PASSWORD });
  const token = String(res.headers['set-cookie']).match(/rf_token=([^;]+)/)![1]!;
  return { tenantId, headers: { Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId } };
}
async function adminSession(): Promise<Session> {
  return sessionFor('ADMIN', (await makeTenant()).id);
}

const valid = { name: 'Gulshan', address: 'Gulshan 2, Dhaka', receiptPrefix: 'GUL' };
const B = '/api/v1/branches';

describe('POST /branches', () => {
  it('creates a branch (ACTIVE, prefix upper-cased, phone optional)', async () => {
    const s = await adminSession();
    const res = await request(app)
      .post(B)
      .set(s.headers)
      .send({ ...valid, receiptPrefix: 'gul', phone: '' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      name: 'Gulshan',
      receiptPrefix: 'GUL',
      status: 'ACTIVE',
      phone: null,
      archivedAt: null,
    });
    const stored = await prisma.branch.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(stored.tenantId).toBe(s.tenantId);
  });

  it('409 on duplicate name (case-insensitive) or prefix within a tenant', async () => {
    const s = await adminSession();
    expect((await request(app).post(B).set(s.headers).send(valid)).status).toBe(201);
    const dupName = await request(app)
      .post(B)
      .set(s.headers)
      .send({ ...valid, name: 'GULSHAN', receiptPrefix: 'GLS' });
    expect(dupName.status).toBe(409);
    expect(dupName.body.error.details).toEqual([{ path: 'name', message: expect.any(String) }]);
    const dupPrefix = await request(app)
      .post(B)
      .set(s.headers)
      .send({ ...valid, name: 'Gulshan 2' });
    expect(dupPrefix.status).toBe(409);
    expect(dupPrefix.body.error.details[0].path).toBe('receiptPrefix');
  });

  it('same name and prefix are allowed in another tenant', async () => {
    const a = await adminSession();
    const b = await adminSession();
    expect((await request(app).post(B).set(a.headers).send(valid)).status).toBe(201);
    expect((await request(app).post(B).set(b.headers).send(valid)).status).toBe(201);
  });

  it('422 on invalid prefix, missing fields, unknown keys', async () => {
    const s = await adminSession();
    const bad = [
      { ...valid, receiptPrefix: 'G' },
      { ...valid, receiptPrefix: 'GULSHN' },
      { ...valid, receiptPrefix: 'G1L' },
      { ...valid, name: undefined },
      { ...valid, address: undefined },
      { ...valid, phone: 'abc' },
      { ...valid, tenantId: s.tenantId },
      { ...valid, status: 'ARCHIVED' },
    ];
    for (const body of bad) {
      const res = await request(app).post(B).set(s.headers).send(body);
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('401 without a session; 403 for COUNTER and SUPER_ADMIN', async () => {
    expect((await request(app).post(B).send(valid)).status).toBe(401);
    const t = await makeTenant();
    const counter = await sessionFor('COUNTER', t.id);
    expect((await request(app).post(B).set(counter.headers).send(valid)).status).toBe(403);
    await makeUser('SUPER_ADMIN', { email: 'sa@x.com' });
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'sa@x.com', password: PASSWORD });
    const token = String(login.headers['set-cookie']).match(/rf_token=([^;]+)/)![1]!;
    const res = await request(app).post(B).set('Authorization', `Bearer ${token}`).send(valid);
    expect(res.status).toBe(403);
  });
});

describe('GET /branches', () => {
  it('admin lists own tenant only, with status filter (default ALL)', async () => {
    const s = await adminSession();
    const other = await makeTenant();
    await makeBranch(other.id, { name: 'Foreign' });
    const active = await makeBranch(s.tenantId, { name: 'Banani' });
    const archived = await makeBranch(s.tenantId, {
      name: 'Dhanmondi',
      status: 'ARCHIVED',
      archivedAt: new Date(),
    });
    const all = await request(app).get(B).set(s.headers);
    expect(all.status).toBe(200);
    expect(all.body.data.map((b: { id: string }) => b.id).sort()).toEqual(
      [active.id, archived.id].sort(),
    );
    const onlyActive = await request(app).get(`${B}?status=ACTIVE`).set(s.headers);
    expect(onlyActive.body.data.map((b: { id: string }) => b.id)).toEqual([active.id]);
    const onlyArchived = await request(app).get(`${B}?status=ARCHIVED`).set(s.headers);
    expect(onlyArchived.body.data.map((b: { id: string }) => b.id)).toEqual([archived.id]);
    expect((await request(app).get(`${B}?status=nope`).set(s.headers)).status).toBe(422);
    expect((await request(app).get(`${B}?foo=1`).set(s.headers)).status).toBe(422);
  });

  it('counter of branch X (HTTP): GET /branches = [X], 200 on X, 403 on Y (carried from T04)', async () => {
    const t = await makeTenant();
    const x = await makeBranch(t.id);
    const y = await makeBranch(t.id);
    const counter = await sessionFor('COUNTER', t.id, x.id);
    const list = await request(app).get(B).set(counter.headers);
    expect(list.status).toBe(200);
    expect(list.body.data.map((b: { id: string }) => b.id)).toEqual([x.id]);
    expect((await request(app).get(`${B}/${x.id}`).set(counter.headers)).status).toBe(200);
    expect((await request(app).get(`${B}/${y.id}`).set(counter.headers)).status).toBe(403);
  });

  it('staffCount counts active staff of each branch', async () => {
    const s = await adminSession();
    const b = await makeBranch(s.tenantId);
    const empty = await makeBranch(s.tenantId);
    for (const isActive of [true, true, false]) {
      await prisma.staffProfile.create({
        data: { tenantId: s.tenantId, branchId: b.id, type: 'GENERAL', name: 'Cook', isActive },
      });
    }
    const res = await request(app).get(B).set(s.headers);
    const count = (id: string) =>
      res.body.data.find((r: { id: string }) => r.id === id)?.staffCount as number;
    expect(count(b.id)).toBe(2);
    expect(count(empty.id)).toBe(0);
    expect((await request(app).get(`${B}/${b.id}`).set(s.headers)).body.data.staffCount).toBe(2);
  });

  it('401 without a session', async () => {
    expect((await request(app).get(B)).status).toBe(401);
  });
});

describe('GET /branches/:id', () => {
  it('admin reads own branch; other tenant / unknown / malformed -> 404', async () => {
    const s = await adminSession();
    const mine = await makeBranch(s.tenantId);
    const foreign = await makeBranch((await makeTenant()).id);
    expect((await request(app).get(`${B}/${mine.id}`).set(s.headers)).body.data.id).toBe(mine.id);
    for (const id of [foreign.id, 'a'.repeat(24), 'nope']) {
      expect((await request(app).get(`${B}/${id}`).set(s.headers)).status, id).toBe(404);
    }
  });

  it("counter gets 403 on a branch that isn't theirs", async () => {
    const t = await makeTenant();
    const y = await makeBranch(t.id);
    const counter = await sessionFor('COUNTER', t.id);
    const res = await request(app).get(`${B}/${y.id}`).set(counter.headers);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});

describe('PATCH /branches/:id', () => {
  it('edits name/address/phone; clearing phone with null or ""', async () => {
    const s = await adminSession();
    const b = await makeBranch(s.tenantId, { phone: '01711000000' });
    const res = await request(app)
      .patch(`${B}/${b.id}`)
      .set(s.headers)
      .send({ name: 'Uttara', address: 'Sector 7', phone: null });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'Uttara', address: 'Sector 7', phone: null });
    const again = await request(app)
      .patch(`${B}/${b.id}`)
      .set(s.headers)
      .send({ phone: '+880 1711-000000' });
    expect(again.body.data.phone).toBe('+880 1711-000000');
    const cleared = await request(app).patch(`${B}/${b.id}`).set(s.headers).send({ phone: '' });
    expect(cleared.body.data.phone).toBeNull();
  });

  it('receiptPrefix is immutable (422) and empty body is rejected', async () => {
    const s = await adminSession();
    const b = await makeBranch(s.tenantId, { receiptPrefix: 'GUL' });
    const res = await request(app)
      .patch(`${B}/${b.id}`)
      .set(s.headers)
      .send({ receiptPrefix: 'NEW' });
    expect(res.status).toBe(422);
    expect((await request(app).patch(`${B}/${b.id}`).set(s.headers).send({})).status).toBe(422);
    const stored = await prisma.branch.findUniqueOrThrow({ where: { id: b.id } });
    expect(stored.receiptPrefix).toBe('GUL');
  });

  it('renaming to another branch name -> 409; keeping own name is fine', async () => {
    const s = await adminSession();
    await makeBranch(s.tenantId, { name: 'Banani' });
    const b = await makeBranch(s.tenantId, { name: 'Gulshan' });
    expect(
      (await request(app).patch(`${B}/${b.id}`).set(s.headers).send({ name: 'banani' })).status,
    ).toBe(409);
    expect(
      (await request(app).patch(`${B}/${b.id}`).set(s.headers).send({ name: 'Gulshan' })).status,
    ).toBe(200);
  });

  it('cross-tenant -> 404; counter -> 403', async () => {
    const s = await adminSession();
    const foreign = await makeBranch((await makeTenant()).id);
    expect(
      (await request(app).patch(`${B}/${foreign.id}`).set(s.headers).send({ name: 'Hack' })).status,
    ).toBe(404);
    const own = await makeBranch(s.tenantId);
    const counter = await sessionFor('COUNTER', s.tenantId);
    expect(
      (await request(app).patch(`${B}/${own.id}`).set(counter.headers).send({ name: 'X1' })).status,
    ).toBe(403);
  });
});

describe('archive / unarchive', () => {
  it('archives and unarchives idempotently; archivedAt kept on repeat archive', async () => {
    const s = await adminSession();
    const b = await makeBranch(s.tenantId);
    const first = await request(app).post(`${B}/${b.id}/archive`).set(s.headers);
    expect(first.status).toBe(200);
    expect(first.body.data.status).toBe('ARCHIVED');
    expect(first.body.data.archivedAt).toBeTruthy();
    const second = await request(app).post(`${B}/${b.id}/archive`).set(s.headers);
    expect(second.body.data.archivedAt).toBe(first.body.data.archivedAt);

    const un = await request(app).post(`${B}/${b.id}/unarchive`).set(s.headers);
    expect(un.body.data).toMatchObject({ status: 'ACTIVE', archivedAt: null });
    const unAgain = await request(app).post(`${B}/${b.id}/unarchive`).set(s.headers);
    expect(unAgain.status).toBe(200);
    expect(unAgain.body.data.status).toBe('ACTIVE');
  });

  it('archived branch is still listed under ALL and editable', async () => {
    const s = await adminSession();
    const b = await makeBranch(s.tenantId);
    await request(app).post(`${B}/${b.id}/archive`).set(s.headers);
    const all = await request(app).get(`${B}?status=ALL`).set(s.headers);
    expect(all.body.data[0]).toMatchObject({ id: b.id, status: 'ARCHIVED' });
    expect(
      (await request(app).patch(`${B}/${b.id}`).set(s.headers).send({ address: 'New addr' }))
        .status,
    ).toBe(200);
  });

  it('cross-tenant -> 404; counter -> 403; no session -> 401', async () => {
    const s = await adminSession();
    const foreign = await makeBranch((await makeTenant()).id);
    expect((await request(app).post(`${B}/${foreign.id}/archive`).set(s.headers)).status).toBe(404);
    const own = await makeBranch(s.tenantId);
    const counter = await sessionFor('COUNTER', s.tenantId);
    expect((await request(app).post(`${B}/${own.id}/archive`).set(counter.headers)).status).toBe(
      403,
    );
    expect((await request(app).post(`${B}/${own.id}/unarchive`)).status).toBe(401);
  });
});

describe('branch scope for COUNTER (service level, real DB)', () => {
  it('counter of branch X reads X, gets 403 on Y, 404 on other tenant; list = [X]', async () => {
    const t = await makeTenant();
    const x = await makeBranch(t.id);
    const y = await makeBranch(t.id);
    const foreign = await makeBranch((await makeTenant()).id);
    const ctx: RequestContext = {
      userId: 'u',
      role: 'COUNTER',
      email: 'c@x.com',
      tenantId: t.id,
      branchId: x.id,
    };
    expect((await getBranch(ctx, x.id)).id).toBe(x.id);
    await expect(getBranch(ctx, y.id)).rejects.toMatchObject({ status: 403 });
    await expect(getBranch(ctx, foreign.id)).rejects.toMatchObject({ status: 404 });
    expect((await listBranches(ctx, { status: 'ALL' })).map((b) => b.id)).toEqual([x.id]);
    expect(await listBranches(ctx, { status: 'ARCHIVED' })).toEqual([]);
  });
});

describe('assertBranchActive', () => {
  it('passes for ACTIVE, throws 409 BRANCH_ARCHIVED for ARCHIVED', () => {
    expect(() => assertBranchActive({ status: 'ACTIVE' })).not.toThrow();
    try {
      assertBranchActive({ status: 'ARCHIVED' });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect(e).toMatchObject({ status: 409, code: 'BRANCH_ARCHIVED' });
    }
  });
});

describe('/tenant/settings', () => {
  const S = '/api/v1/tenant/settings';
  it('admin reads and updates own tenant cutoff hour', async () => {
    const s = await adminSession();
    expect((await request(app).get(S).set(s.headers)).body.data).toEqual({ cutoffHour: 4 });
    const res = await request(app).patch(S).set(s.headers).send({ cutoffHour: 0 });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ cutoffHour: 0 });
    const stored = await prisma.tenant.findUniqueOrThrow({ where: { id: s.tenantId } });
    expect(stored.cutoffHour).toBe(0);
  });

  it('only touches the caller tenant', async () => {
    const s = await adminSession();
    const other = await makeTenant();
    await request(app).patch(S).set(s.headers).send({ cutoffHour: 6 });
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: other.id } })).cutoffHour).toBe(4);
  });

  it('422 on out-of-range, non-integer, string and unknown keys', async () => {
    const s = await adminSession();
    for (const body of [
      { cutoffHour: -1 },
      { cutoffHour: 24 },
      { cutoffHour: 4.5 },
      { cutoffHour: '4' },
      {},
      { cutoffHour: 4, tenantId: s.tenantId },
    ]) {
      expect(
        (await request(app).patch(S).set(s.headers).send(body)).status,
        JSON.stringify(body),
      ).toBe(422);
    }
  });

  it('401 without session; COUNTER may read (T09) but not change it', async () => {
    expect((await request(app).get(S)).status).toBe(401);
    const t = await makeTenant();
    const counter = await sessionFor('COUNTER', t.id);
    const read = await request(app).get(S).set(counter.headers);
    expect(read.status).toBe(200);
    expect(read.body.data).toEqual({ cutoffHour: 4 });
    expect((await request(app).patch(S).set(counter.headers).send({ cutoffHour: 5 })).status).toBe(
      403,
    );
  });
});
