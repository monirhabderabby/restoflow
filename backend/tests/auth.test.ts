import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { seedSuperAdmin } from '../prisma/seed.js';
import { PASSWORD, makeTenant, makeUser, resetDb } from './helpers/db.js';
import { createGuardApp } from './helpers/guardApp.js';
import { assertBranchAccess } from '../src/middleware/branchScope.js';
import type { RequestContext } from '../src/lib/context.js';

const app = createApp();
beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

const login = (email: string, password = PASSWORD, tenantId?: string, a = app) => {
  const r = request(a).post('/api/v1/auth/login');
  if (tenantId) r.set('X-Tenant-Id', tenantId);
  return r.send({ email, password });
};

describe('POST /auth/login', () => {
  it('SUPER_ADMIN logs in without tenant header; cookie is httpOnly', async () => {
    const sa = await makeUser('SUPER_ADMIN', { email: 'sa@x.com' });
    const res = await login('SA@X.com');
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ id: sa.id, role: 'SUPER_ADMIN', tenantId: null });
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toContain('rf_token=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  it('ADMIN logs in with matching tenant header', async () => {
    const t = await makeTenant();
    const u = await makeUser('ADMIN', { tenantId: t.id, email: 'a@x.com' });
    const res = await login('a@x.com', PASSWORD, t.id);
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ id: u.id, role: 'ADMIN', tenantId: t.id });
  });

  it('ADMIN without tenant header is rejected; wrong tenant header is rejected', async () => {
    const t = await makeTenant();
    const other = await makeTenant();
    await makeUser('ADMIN', { tenantId: t.id, email: 'a@x.com' });
    expect((await login('a@x.com')).status).toBe(401);
    expect((await login('a@x.com', PASSWORD, other.id)).status).toBe(401);
    expect((await login('a@x.com', PASSWORD, 'not-an-id')).status).toBe(401);
  });

  it('SUPER_ADMIN with a tenant header is rejected', async () => {
    const t = await makeTenant();
    await makeUser('SUPER_ADMIN', { email: 'sa@x.com' });
    expect((await login('sa@x.com', PASSWORD, t.id)).status).toBe(401);
  });

  it('gives the same generic error for wrong password and unknown email', async () => {
    await makeUser('SUPER_ADMIN', { email: 'sa@x.com' });
    const wrong = await login('sa@x.com', 'bad-password-123');
    const unknown = await login('nobody@x.com');
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects inactive users and inactive tenants', async () => {
    const t = await makeTenant();
    await makeUser('ADMIN', { tenantId: t.id, email: 'off@x.com', isActive: false });
    expect((await login('off@x.com', PASSWORD, t.id)).status).toBe(401);
    const dead = await makeTenant({ isActive: false });
    await makeUser('ADMIN', { tenantId: dead.id, email: 'dead@x.com' });
    expect((await login('dead@x.com', PASSWORD, dead.id)).status).toBe(401);
  });

  it('rejects unknown body keys (no mass-assignment of role/tenantId)', async () => {
    await makeUser('SUPER_ADMIN', { email: 'sa@x.com' });
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'sa@x.com', password: PASSWORD, role: 'SUPER_ADMIN', tenantId: 'x' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rate-limits repeated failures (429) but not successes', async () => {
    await makeUser('SUPER_ADMIN', { email: 'sa@x.com' });
    const limited = createApp({ loginMaxAttempts: 3 });
    for (let i = 0; i < 3; i++)
      expect((await login('sa@x.com', 'wrong-pass-1', undefined, limited)).status).toBe(401);
    expect((await login('sa@x.com', 'wrong-pass-1', undefined, limited)).status).toBe(429);
    const fresh = createApp({ loginMaxAttempts: 2 });
    for (let i = 0; i < 5; i++)
      expect((await login('sa@x.com', PASSWORD, undefined, fresh)).status).toBe(200);
  });
});

describe('session: /auth/me, logout, token handling', () => {
  it('/me works with cookie and Bearer, and 401 without credentials', async () => {
    const t = await makeTenant();
    await makeUser('ADMIN', { tenantId: t.id, email: 'a@x.com' });
    const agent = request.agent(app);
    const res = await agent
      .post('/api/v1/auth/login')
      .set('X-Tenant-Id', t.id)
      .send({ email: 'a@x.com', password: PASSWORD });
    const me = await agent.get('/api/v1/auth/me').set('X-Tenant-Id', t.id);
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe('a@x.com');

    const bearer = String(res.headers['set-cookie']).match(/rf_token=([^;]+)/)![1]!;
    const viaBearer = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${bearer}`)
      .set('X-Tenant-Id', t.id);
    expect(viaBearer.status).toBe(200);
    expect((await request(app).get('/api/v1/auth/me')).status).toBe(401);
    expect(
      (await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer garbage')).status,
    ).toBe(401);
  });

  it('tenant header must match on authenticated calls (403 otherwise)', async () => {
    const t = await makeTenant();
    const other = await makeTenant();
    await makeUser('ADMIN', { tenantId: t.id, email: 'a@x.com' });
    const res = await login('a@x.com', PASSWORD, t.id);
    const token = String(res.headers['set-cookie']).match(/rf_token=([^;]+)/)![1]!;
    const call = (hdr?: string) => {
      const r = request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);
      return hdr ? r.set('X-Tenant-Id', hdr) : r;
    };
    expect((await call(other.id)).status).toBe(403);
    expect((await call()).status).toBe(403);
    expect((await call(t.id)).status).toBe(200);
  });

  it("a deactivated user's existing token stops working immediately", async () => {
    await makeUser('SUPER_ADMIN', { email: 'sa@x.com' });
    const res = await login('sa@x.com');
    const token = String(res.headers['set-cookie']).match(/rf_token=([^;]+)/)![1]!;
    expect(
      (await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`)).status,
    ).toBe(200);
    await prisma.user.updateMany({ where: { email: 'sa@x.com' }, data: { isActive: false } });
    expect(
      (await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`)).status,
    ).toBe(401);
  });

  it('logout clears the cookie', async () => {
    const res = await request(app).post('/api/v1/auth/logout');
    expect(res.status).toBe(200);
    expect(String(res.headers['set-cookie'])).toMatch(/rf_token=;/);
  });
});

describe('guards', () => {
  const branchA = { id: 'a'.repeat(24), tenantId: '' };
  const tokenFor = async (email: string, tenantId?: string) =>
    String((await login(email, PASSWORD, tenantId)).headers['set-cookie']).match(
      /rf_token=([^;]+)/,
    )![1]!;

  it('requireRole returns 403 for the wrong role and passes the right one', async () => {
    const t = await makeTenant();
    await makeUser('ADMIN', { tenantId: t.id, email: 'a@x.com' });
    await makeUser('SUPER_ADMIN', { email: 'sa@x.com' });
    const g = createGuardApp([]);
    const admin = await tokenFor('a@x.com', t.id);
    const sa = await tokenFor('sa@x.com');
    const hit = (path: string, tok: string, tenant?: string) => {
      const r = request(g).get(path).set('Authorization', `Bearer ${tok}`);
      return tenant ? r.set('X-Tenant-Id', tenant) : r;
    };
    expect((await hit('/admin-only', admin, t.id)).status).toBe(200);
    expect((await hit('/sa-only', admin, t.id)).status).toBe(403);
    expect((await hit('/sa-only', sa)).status).toBe(200);
    expect((await hit('/admin-only', sa)).status).toBe(403);
    expect((await request(g).get('/admin-only')).status).toBe(401);
  });

  it('branchScope: admin own-tenant ok, other-tenant 404 (not 403), unknown 404', async () => {
    const t = await makeTenant();
    const other = await makeTenant();
    await makeUser('ADMIN', { tenantId: t.id, email: 'a@x.com' });
    const g = createGuardApp([
      { id: branchA.id, tenantId: t.id },
      { id: 'b'.repeat(24), tenantId: other.id },
    ]);
    const tok = await tokenFor('a@x.com', t.id);
    const hit = (id: string) =>
      request(g)
        .get(`/branches/${id}`)
        .set('Authorization', `Bearer ${tok}`)
        .set('X-Tenant-Id', t.id);
    expect((await hit(branchA.id)).status).toBe(200);
    expect((await hit('b'.repeat(24))).status).toBe(404);
    expect((await hit('c'.repeat(24))).status).toBe(404);
  });

  it('assertBranchAccess: counter limited to own branch (403), SUPER_ADMIN denied', () => {
    const ctx = (over: Partial<RequestContext>): RequestContext => ({
      userId: 'u',
      role: 'COUNTER',
      email: 'e',
      tenantId: 't1',
      branchId: 'b1',
      ...over,
    });
    expect(assertBranchAccess(ctx({}), { id: 'b1', tenantId: 't1' })).toBeTruthy();
    expect(() => assertBranchAccess(ctx({}), { id: 'b2', tenantId: 't1' })).toThrow(
      /not permitted/,
    );
    expect(() => assertBranchAccess(ctx({}), { id: 'b1', tenantId: 't2' })).toThrow(/not found/);
    expect(() =>
      assertBranchAccess(ctx({ role: 'SUPER_ADMIN', tenantId: null, branchId: null }), {
        id: 'b1',
        tenantId: 't1',
      }),
    ).toThrow();
    expect(
      assertBranchAccess(ctx({ role: 'ADMIN', branchId: null }), { id: 'b9', tenantId: 't1' }),
    ).toBeTruthy();
  });
});

describe('seed', () => {
  it('creates the SUPER_ADMIN once (idempotent) and it can log in', async () => {
    expect(await seedSuperAdmin(prisma, 'Owner@Restoflow.app', 'a-long-password-1')).toBe(true);
    expect(await seedSuperAdmin(prisma, 'owner@restoflow.app', 'a-long-password-1')).toBe(false);
    expect(await prisma.user.count({ where: { role: 'SUPER_ADMIN' } })).toBe(1);
    const res = await login('owner@restoflow.app', 'a-long-password-1');
    expect(res.status).toBe(200);
    const row = await prisma.user.findFirstOrThrow({ where: { role: 'SUPER_ADMIN' } });
    expect(row.passwordHash.startsWith('$2')).toBe(true);
  });
  it('rejects short passwords', async () => {
    await expect(seedSuperAdmin(prisma, 'x@y.com', 'short')).rejects.toThrow();
  });
});
