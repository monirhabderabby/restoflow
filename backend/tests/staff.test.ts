import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { PASSWORD, makeBranch, makeTenant, makeUser, resetDb } from './helpers/db.js';

const app = createApp();
beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

const S = '/api/v1/staff';
const AVATAR = 'https://files.edgestore.dev/abc/staffAvatars/_public/me.png';
type Headers = Record<string, string>;

async function loginHeaders(email: string, password: string, tenantId: string): Promise<Headers> {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .set('X-Tenant-Id', tenantId)
    .send({ email, password });
  expect(res.status, `login ${email}`).toBe(200);
  const token = String(res.headers['set-cookie']).match(/rf_token=([^;]+)/)![1]!;
  return { Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId };
}

async function adminFixture(): Promise<{ tenantId: string; h: Headers; branchId: string }> {
  const tenant = await makeTenant();
  const admin = await makeUser('ADMIN', { tenantId: tenant.id });
  const branch = await makeBranch(tenant.id);
  return {
    tenantId: tenant.id,
    branchId: branch.id,
    h: await loginHeaders(admin.email, PASSWORD, tenant.id),
  };
}

const counterBody = (branchId: string, email = 'cashier@resto.test') => ({
  branchId,
  type: 'COUNTER',
  name: 'Rahim Uddin',
  designation: 'Cashier',
  credentials: { email, password: 'counter-pass-123' },
});
const generalBody = (branchId: string, name = 'Karim Chef') => ({
  branchId,
  type: 'GENERAL',
  name,
  designation: 'Chef',
});

const noSecrets = (body: unknown): void => {
  const json = JSON.stringify(body);
  expect(json).not.toMatch(/password/i);
  expect(json).not.toMatch(/\$2[aby]\$/);
};

describe('POST /staff', () => {
  it('creates a COUNTER: User(role COUNTER) + linked profile, password hashed, never returned', async () => {
    const { h, branchId, tenantId } = await adminFixture();
    const res = await request(app).post(S).set(h).send(counterBody(branchId, 'Cashier@Resto.test'));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      type: 'COUNTER',
      name: 'Rahim Uddin',
      email: 'cashier@resto.test',
      canLogIn: true,
      isActive: true,
      branch: { id: branchId },
    });
    noSecrets(res.body);
    const profile = await prisma.staffProfile.findUniqueOrThrow({
      where: { id: res.body.data.id },
    });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: profile.userId! } });
    expect(user).toMatchObject({ role: 'COUNTER', tenantId, email: 'cashier@resto.test' });
    expect(user.passwordHash.startsWith('$2')).toBe(true);
  });

  it('creates GENERAL staff with no User row; many GENERAL profiles may coexist', async () => {
    const { h, branchId, tenantId } = await adminFixture();
    for (const name of ['Karim Chef', 'Jamal Waiter', 'Rina Cleaner']) {
      const res = await request(app).post(S).set(h).send(generalBody(branchId, name));
      expect(res.status, name).toBe(201);
      expect(res.body.data).toMatchObject({ type: 'GENERAL', email: null, canLogIn: false });
    }
    expect(await prisma.staffProfile.count({ where: { tenantId, userId: null } })).toBe(3);
    // Only the ADMIN exists as a user in this tenant.
    expect(await prisma.user.count({ where: { tenantId } })).toBe(1);
  });

  it('422: GENERAL with credentials, COUNTER without, unknown keys (mass assignment)', async () => {
    const { h, branchId } = await adminFixture();
    const bad: object[] = [
      { ...generalBody(branchId), credentials: { email: 'g@x.com', password: 'long-enough-1' } },
      { ...counterBody(branchId), credentials: undefined },
      { ...generalBody(branchId), role: 'ADMIN' },
      { ...generalBody(branchId), tenantId: branchId },
      { ...generalBody(branchId), userId: branchId },
      { ...generalBody(branchId), isActive: false },
      { ...counterBody(branchId), credentials: { email: 'c@x.com', password: 'short' } },
      { ...generalBody(branchId), avatarUrl: 'https://evil.example.com/a.png' },
      { ...generalBody(branchId), avatarUrl: 'http://files.edgestore.dev/a.png' },
      { ...generalBody(branchId), type: 'MANAGER' },
      { ...generalBody(branchId), name: ' ' },
    ];
    for (const body of bad) {
      const res = await request(app).post(S).set(h).send(body);
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    const credsErr = await request(app).post(S).set(h).send(bad[0]);
    expect(credsErr.body.error.details[0].path).toBe('credentials');
    expect(await prisma.staffProfile.count()).toBe(0);
  });

  it('accepts an EdgeStore avatar URL', async () => {
    const { h, branchId } = await adminFixture();
    const res = await request(app)
      .post(S)
      .set(h)
      .send({ ...generalBody(branchId), avatarUrl: AVATAR, phone: '' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ avatarUrl: AVATAR, phone: null });
  });

  it('409 on duplicate email (any tenant) and nothing is half-created', async () => {
    const { h, branchId } = await adminFixture();
    const other = await adminFixture();
    expect((await request(app).post(S).set(h).send(counterBody(branchId))).status).toBe(201);
    const dup = await request(app).post(S).set(other.h).send(counterBody(other.branchId));
    expect(dup.status).toBe(409);
    expect(dup.body.error.details).toEqual([
      { path: 'credentials.email', message: expect.any(String) },
    ]);
    expect(await prisma.staffProfile.count()).toBe(1);
    expect(await prisma.user.count({ where: { role: 'COUNTER' } })).toBe(1);
  });

  it('branch must be own tenant (404) and active (409 BRANCH_ARCHIVED)', async () => {
    const { h, tenantId } = await adminFixture();
    const foreign = await makeBranch((await makeTenant()).id);
    expect((await request(app).post(S).set(h).send(generalBody(foreign.id))).status).toBe(404);
    const archived = await makeBranch(tenantId, { status: 'ARCHIVED', archivedAt: new Date() });
    const res = await request(app).post(S).set(h).send(counterBody(archived.id));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BRANCH_ARCHIVED');
    expect(await prisma.user.count({ where: { role: 'COUNTER' } })).toBe(0);
  });
});

describe('COUNTER login and branch derivation', () => {
  it('created COUNTER logs in; /me shows its branch and name', async () => {
    const { h, branchId, tenantId } = await adminFixture();
    await request(app).post(S).set(h).send(counterBody(branchId));
    const ch = await loginHeaders('cashier@resto.test', 'counter-pass-123', tenantId);
    const me = await request(app).get('/api/v1/auth/me').set(ch);
    expect(me.body.data.user).toMatchObject({ role: 'COUNTER', branchId, name: 'Rahim Uddin' });
  });

  it('GENERAL has no login path: a login attempt with a made-up email is a generic 401', async () => {
    const { h, branchId, tenantId } = await adminFixture();
    await request(app).post(S).set(h).send(generalBody(branchId));
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Tenant-Id', tenantId)
      .send({ email: 'karim.chef@resto.test', password: 'whatever-pass-1' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('COUNTER user with no profile: login 401; with an inactive profile: existing token 403', async () => {
    const t = await makeTenant();
    // A COUNTER user whose profile was never created (e.g. data repaired by hand).
    const pw = await makeUser('COUNTER', { tenantId: t.id, email: 'c@x.com' });
    await prisma.user.create({
      data: {
        tenantId: t.id,
        role: 'COUNTER',
        email: 'orphan@x.com',
        passwordHash: pw.passwordHash,
      },
    });
    const orphanLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Tenant-Id', t.id)
      .send({ email: 'orphan@x.com', password: PASSWORD });
    expect(orphanLogin.status).toBe(401);

    const ch = await loginHeaders('c@x.com', PASSWORD, t.id);
    await prisma.staffProfile.updateMany({ where: { userId: pw.id }, data: { isActive: false } });
    expect((await request(app).get('/api/v1/auth/me').set(ch)).status).toBe(403);
  });
});

describe('GET /staff', () => {
  it('lists own tenant only, filters by branch/type/status, paginates; no secrets', async () => {
    const { h, branchId, tenantId } = await adminFixture();
    const other = await makeBranch(tenantId);
    await request(app).post(S).set(h).send(counterBody(branchId));
    await request(app).post(S).set(h).send(generalBody(branchId, 'Anis'));
    await request(app).post(S).set(h).send(generalBody(other.id, 'Bably'));
    const foreign = await adminFixture();
    await request(app).post(S).set(foreign.h).send(generalBody(foreign.branchId, 'Foreign'));

    const all = await request(app).get(S).set(h);
    expect(all.status).toBe(200);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 20, total: 3 });
    expect(all.body.data.map((s: { name: string }) => s.name)).toEqual([
      'Anis',
      'Bably',
      'Rahim Uddin',
    ]);
    noSecrets(all.body);

    const byBranch = await request(app).get(`${S}?branchId=${other.id}`).set(h);
    expect(byBranch.body.data.map((s: { name: string }) => s.name)).toEqual(['Bably']);
    const counters = await request(app).get(`${S}?type=COUNTER`).set(h);
    expect(counters.body.meta.total).toBe(1);
    const page2 = await request(app).get(`${S}?page=2&pageSize=2`).set(h);
    expect(page2.body.data).toHaveLength(1);
    expect(page2.body.meta).toEqual({ page: 2, pageSize: 2, total: 3 });

    const anis = all.body.data[0].id as string;
    await request(app).post(`${S}/${anis}/deactivate`).set(h);
    expect((await request(app).get(`${S}?status=INACTIVE`).set(h)).body.data[0].id).toBe(anis);
    expect((await request(app).get(`${S}?status=ACTIVE`).set(h)).body.meta.total).toBe(2);
  });

  it('422 on bad query; 404 when filtering by another tenant’s branch', async () => {
    const { h } = await adminFixture();
    for (const q of ['type=ADMIN', 'pageSize=500', 'page=0', 'foo=1', 'branchId=nope']) {
      expect((await request(app).get(`${S}?${q}`).set(h)).status, q).toBe(422);
    }
    const foreign = await makeBranch((await makeTenant()).id);
    expect((await request(app).get(`${S}?branchId=${foreign.id}`).set(h)).status).toBe(404);
  });
});

describe('GET /staff/:id and PATCH /staff/:id', () => {
  it('get: own 200; other tenant / unknown / malformed -> 404', async () => {
    const { h, branchId } = await adminFixture();
    const mine = (await request(app).post(S).set(h).send(generalBody(branchId))).body.data.id;
    const foreign = await adminFixture();
    const theirs = (await request(app).post(S).set(foreign.h).send(generalBody(foreign.branchId)))
      .body.data.id;
    const res = await request(app).get(`${S}/${mine}`).set(h);
    expect(res.body.data).toMatchObject({ id: mine, transfers: [] });
    for (const id of [theirs, 'a'.repeat(24), 'nope']) {
      expect((await request(app).get(`${S}/${id}`).set(h)).status, id).toBe(404);
    }
  });

  it('patch: edits profile fields, clears with null or ""; type/branchId/role not patchable', async () => {
    const { h, branchId } = await adminFixture();
    const id = (
      await request(app)
        .post(S)
        .set(h)
        .send({ ...generalBody(branchId), phone: '01711000000', notes: 'Night shift' })
    ).body.data.id;
    const res = await request(app).patch(`${S}/${id}`).set(h).send({
      name: 'Karim Hossain',
      phone: null,
      notes: '',
      homeAddress: 'Mirpur 10, Dhaka',
      avatarUrl: AVATAR,
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      name: 'Karim Hossain',
      phone: null,
      notes: null,
      homeAddress: 'Mirpur 10, Dhaka',
      avatarUrl: AVATAR,
    });
    for (const body of [
      { type: 'COUNTER' },
      { branchId },
      { role: 'ADMIN' },
      { userId: branchId },
      { avatarUrl: 'https://evil.example.com/x.png' },
      {},
    ]) {
      expect(
        (await request(app).patch(`${S}/${id}`).set(h).send(body)).status,
        JSON.stringify(body),
      ).toBe(422);
    }
    const foreign = await adminFixture();
    expect(
      (await request(app).patch(`${S}/${id}`).set(foreign.h).send({ name: 'Hack' })).status,
    ).toBe(404);
  });
});

describe('POST /staff/:id/transfer', () => {
  it('moves a COUNTER: its branch changes on the next request and history is appended', async () => {
    const { h, branchId, tenantId } = await adminFixture();
    const target = await makeBranch(tenantId, { name: 'Banani' });
    const id = (await request(app).post(S).set(h).send(counterBody(branchId))).body.data.id;
    const ch = await loginHeaders('cashier@resto.test', 'counter-pass-123', tenantId);
    expect((await request(app).get(`/api/v1/branches/${branchId}`).set(ch)).status).toBe(200);

    const res = await request(app)
      .post(`${S}/${id}/transfer`)
      .set(h)
      .send({ toBranchId: target.id });
    expect(res.status).toBe(200);
    expect(res.body.data.branch).toMatchObject({ id: target.id, name: 'Banani' });
    expect(res.body.data.transfers).toEqual([
      {
        id: expect.any(String),
        from: { id: branchId, name: expect.any(String) },
        to: { id: target.id, name: 'Banani' },
        at: expect.any(String),
      },
    ]);
    // Same token, new branch: derived from the profile on every request.
    expect((await request(app).get('/api/v1/auth/me').set(ch)).body.data.user.branchId).toBe(
      target.id,
    );
    expect((await request(app).get(`/api/v1/branches/${branchId}`).set(ch)).status).toBe(403);
    expect((await request(app).get(`/api/v1/branches/${target.id}`).set(ch)).status).toBe(200);
    const row = await prisma.staffTransfer.findFirstOrThrow({ where: { staffId: id } });
    expect(row.byUserId).toBeTruthy();
  });

  it('rejects same branch (422), archived (409), other tenant (404), malformed (422)', async () => {
    const { h, branchId, tenantId } = await adminFixture();
    const id = (await request(app).post(S).set(h).send(generalBody(branchId))).body.data.id;
    const send = (toBranchId: string) =>
      request(app).post(`${S}/${id}/transfer`).set(h).send({ toBranchId });
    expect((await send(branchId)).status).toBe(422);
    const archived = await makeBranch(tenantId, { status: 'ARCHIVED', archivedAt: new Date() });
    expect((await send(archived.id)).body.error.code).toBe('BRANCH_ARCHIVED');
    const foreign = await makeBranch((await makeTenant()).id);
    expect((await send(foreign.id)).status).toBe(404);
    expect((await send('nope')).status).toBe(422);
    expect(await prisma.staffTransfer.count()).toBe(0);
    // T07 adds the order-history check: a transfer must not change past orders' branch/creator.
  });
});

describe('activate / deactivate / reset-password', () => {
  it('deactivating a COUNTER blocks login and its existing token at once; activate restores', async () => {
    const { h, branchId, tenantId } = await adminFixture();
    const id = (await request(app).post(S).set(h).send(counterBody(branchId))).body.data.id;
    const ch = await loginHeaders('cashier@resto.test', 'counter-pass-123', tenantId);

    const off = await request(app).post(`${S}/${id}/deactivate`).set(h);
    expect(off.body.data).toMatchObject({ isActive: false, canLogIn: false });
    expect((await request(app).get('/api/v1/auth/me').set(ch)).status).toBe(401);
    const relogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Tenant-Id', tenantId)
      .send({ email: 'cashier@resto.test', password: 'counter-pass-123' });
    expect(relogin.status).toBe(401);
    expect((await request(app).post(`${S}/${id}/deactivate`).set(h)).status).toBe(200);

    const on = await request(app).post(`${S}/${id}/activate`).set(h);
    expect(on.body.data).toMatchObject({ isActive: true, canLogIn: true });
    await loginHeaders('cashier@resto.test', 'counter-pass-123', tenantId);
  });

  it('GENERAL can be deactivated; it never gets a User row', async () => {
    const { h, branchId } = await adminFixture();
    const id = (await request(app).post(S).set(h).send(generalBody(branchId))).body.data.id;
    expect((await request(app).post(`${S}/${id}/deactivate`).set(h)).body.data.isActive).toBe(
      false,
    );
    expect(await prisma.user.count({ where: { role: 'COUNTER' } })).toBe(0);
  });

  it('reset-password: COUNTER logs in with the new password only; GENERAL -> 422', async () => {
    const { h, branchId, tenantId } = await adminFixture();
    const id = (await request(app).post(S).set(h).send(counterBody(branchId))).body.data.id;
    const res = await request(app)
      .post(`${S}/${id}/reset-password`)
      .set(h)
      .send({ password: 'brand-new-pass-9' });
    expect(res.body).toEqual({ data: { ok: true } });
    await loginHeaders('cashier@resto.test', 'brand-new-pass-9', tenantId);
    const old = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Tenant-Id', tenantId)
      .send({ email: 'cashier@resto.test', password: 'counter-pass-123' });
    expect(old.status).toBe(401);
    expect(
      (await request(app).post(`${S}/${id}/reset-password`).set(h).send({ password: 'short' }))
        .status,
    ).toBe(422);

    const gen = (await request(app).post(S).set(h).send(generalBody(branchId))).body.data.id;
    const genRes = await request(app)
      .post(`${S}/${gen}/reset-password`)
      .set(h)
      .send({ password: 'brand-new-pass-9' });
    expect(genRes.status).toBe(422);
  });
});

describe('authorization', () => {
  it('401 without a session; COUNTER and SUPER_ADMIN 403 on every staff route', async () => {
    const { h, branchId, tenantId } = await adminFixture();
    const id = (await request(app).post(S).set(h).send(generalBody(branchId))).body.data.id;
    const counter = await makeUser('COUNTER', { tenantId, branchId });
    const ch = await loginHeaders(counter.email, PASSWORD, tenantId);
    await makeUser('SUPER_ADMIN', { email: 'sa@x.com' });
    const saLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'sa@x.com', password: PASSWORD });
    const saToken = String(saLogin.headers['set-cookie']).match(/rf_token=([^;]+)/)![1]!;
    const sa = { Authorization: `Bearer ${saToken}` };

    const calls: [string, string, object?][] = [
      ['get', S],
      ['post', S, generalBody(branchId)],
      ['get', `${S}/${id}`],
      ['patch', `${S}/${id}`, { name: 'Hack' }],
      ['post', `${S}/${id}/transfer`, { toBranchId: branchId }],
      ['post', `${S}/${id}/deactivate`],
      ['post', `${S}/${id}/activate`],
      ['post', `${S}/${id}/reset-password`, { password: 'long-enough-1' }],
    ];
    for (const [method, path, body] of calls) {
      const call = (headers: Headers) => {
        const req =
          method === 'get'
            ? request(app).get(path)
            : method === 'patch'
              ? request(app).patch(path)
              : request(app).post(path);
        return req.set(headers).send(body);
      };
      expect((await call({})).status, `anon ${method} ${path}`).toBe(401);
      expect((await call(ch)).status, `counter ${method} ${path}`).toBe(403);
      expect((await call(sa)).status, `sa ${method} ${path}`).toBe(403);
    }
  });
});
