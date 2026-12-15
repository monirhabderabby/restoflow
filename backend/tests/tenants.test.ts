import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { PASSWORD, makeTenant, makeUser, resetDb } from './helpers/db.js';

const app = createApp();
beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

async function tokenOf(email: string, tenantId?: string): Promise<string> {
  const r = request(app).post('/api/v1/auth/login');
  if (tenantId) r.set('X-Tenant-Id', tenantId);
  const res = await r.send({ email, password: PASSWORD });
  return String(res.headers['set-cookie']).match(/rf_token=([^;]+)/)![1]!;
}
const sa = async () => {
  await makeUser('SUPER_ADMIN', { email: 'sa@x.com' });
  return tokenOf('sa@x.com');
};
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

const valid = {
  name: 'Kacchi Bhai',
  hqAddress: 'Gulshan 2, Dhaka',
  subdomain: 'kacchibhai',
  logoUrl: 'https://files.edgestore.dev/abc/tenantLogos/_public/logo.png',
};

describe('POST /tenants', () => {
  it('creates a tenant with required fields; slogan optional', async () => {
    const t = await sa();
    const res = await request(app).post('/api/v1/tenants').set(auth(t)).send(valid);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      name: 'Kacchi Bhai',
      subdomain: 'kacchibhai',
      slogan: null,
      cutoffHour: 4,
      adminCount: 0,
    });
    const withSlogan = await request(app)
      .post('/api/v1/tenants')
      .set(auth(t))
      .send({ ...valid, subdomain: 'second', slogan: 'Best in town' });
    expect(withSlogan.body.data.slogan).toBe('Best in town');
  });

  it('rejects missing logo / name / hqAddress / subdomain (422)', async () => {
    const t = await sa();
    for (const key of ['logoUrl', 'name', 'hqAddress', 'subdomain'] as const) {
      const body: Record<string, unknown> = { ...valid };
      delete body[key];
      const res = await request(app).post('/api/v1/tenants').set(auth(t)).send(body);
      expect(res.status, key).toBe(422);
    }
  });

  it('rejects non-EdgeStore, http and lookalike logo URLs', async () => {
    const t = await sa();
    for (const logoUrl of [
      'https://evil.com/logo.png',
      'http://files.edgestore.dev/a.png',
      'https://files.edgestore.dev.evil.com/a.png',
      'javascript:alert(1)',
      'nope',
    ]) {
      const res = await request(app)
        .post('/api/v1/tenants')
        .set(auth(t))
        .send({ ...valid, logoUrl });
      expect(res.status, logoUrl).toBe(422);
    }
  });

  it('validates subdomain format and lower-cases it; duplicate -> 409', async () => {
    const t = await sa();
    for (const subdomain of ['a', 'has space', '-bad', 'bad-', 'under_score', 'x.restoflow.app']) {
      expect(
        (
          await request(app)
            .post('/api/v1/tenants')
            .set(auth(t))
            .send({ ...valid, subdomain })
        ).status,
        subdomain,
      ).toBe(422);
    }
    const ok = await request(app)
      .post('/api/v1/tenants')
      .set(auth(t))
      .send({ ...valid, subdomain: 'KacchiBhai' });
    expect(ok.body.data.subdomain).toBe('kacchibhai');
    const dup = await request(app).post('/api/v1/tenants').set(auth(t)).send(valid);
    expect(dup.status).toBe(409);
  });

  it('rejects unknown keys', async () => {
    const t = await sa();
    const res = await request(app)
      .post('/api/v1/tenants')
      .set(auth(t))
      .send({ ...valid, cutoffHour: 9, isActive: false });
    expect(res.status).toBe(422);
  });

  it('only SUPER_ADMIN: ADMIN/COUNTER 403, anonymous 401', async () => {
    const tenant = await makeTenant();
    await makeUser('ADMIN', { tenantId: tenant.id, email: 'a@x.com' });
    await makeUser('COUNTER', { tenantId: tenant.id, email: 'c@x.com' });
    for (const email of ['a@x.com', 'c@x.com']) {
      const tok = await tokenOf(email, tenant.id);
      const h = { ...auth(tok), 'X-Tenant-Id': tenant.id };
      expect((await request(app).post('/api/v1/tenants').set(h).send(valid)).status).toBe(403);
      expect((await request(app).get('/api/v1/tenants').set(h)).status).toBe(403);
      expect(
        (
          await request(app)
            .post(`/api/v1/tenants/${tenant.id}/admin`)
            .set(h)
            .send({ email: 'n@x.com', password: 'long-enough-pw' })
        ).status,
      ).toBe(403);
    }
    expect((await request(app).get('/api/v1/tenants')).status).toBe(401);
  });
});

describe('GET /tenants', () => {
  it('lists tenants with admin status; get by id; bad/unknown id -> 404', async () => {
    const t = await sa();
    const a = await makeTenant({ name: 'A' });
    await makeTenant({ name: 'B' });
    await makeUser('ADMIN', { tenantId: a.id, email: 'adm@x.com' });
    const list = await request(app).get('/api/v1/tenants').set(auth(t));
    expect(list.status).toBe(200);
    const byName = Object.fromEntries(
      list.body.data.map((x: { name: string; adminCount: number }) => [x.name, x.adminCount]),
    );
    expect(byName).toEqual({ A: 1, B: 0 });
    expect(
      (await request(app).get(`/api/v1/tenants/${a.id}`).set(auth(t))).body.data.admin.email,
    ).toBe('adm@x.com');
    expect((await request(app).get('/api/v1/tenants/zzz').set(auth(t))).status).toBe(404);
    expect(
      (
        await request(app)
          .get(`/api/v1/tenants/${'a'.repeat(24)}`)
          .set(auth(t))
      ).status,
    ).toBe(404);
  });
});

describe('POST /tenants/:id/admin', () => {
  it('creates a hashed ADMIN who can log in; response has no credential material', async () => {
    const t = await sa();
    const tenant = await makeTenant();
    const res = await request(app)
      .post(`/api/v1/tenants/${tenant.id}/admin`)
      .set(auth(t))
      .send({ email: 'Owner@Kacchi.com', password: 'a-strong-password' });
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({
      id: expect.any(String),
      email: 'owner@kacchi.com',
      role: 'ADMIN',
      tenantId: tenant.id,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash|\$2[aby]\$/i);
    const row = await prisma.user.findUniqueOrThrow({ where: { email: 'owner@kacchi.com' } });
    expect(row.passwordHash).not.toContain('a-strong-password');
    expect(row.passwordHash.startsWith('$2')).toBe(true);
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Tenant-Id', tenant.id)
      .send({ email: 'owner@kacchi.com', password: 'a-strong-password' });
    expect(login.status).toBe(200);
    expect(login.body.data.user.role).toBe('ADMIN');
  });

  it('second admin 409; duplicate email across tenants 409; weak password 422; unknown tenant 404', async () => {
    const t = await sa();
    const one = await makeTenant();
    const two = await makeTenant();
    const post = (id: string, body: object) =>
      request(app).post(`/api/v1/tenants/${id}/admin`).set(auth(t)).send(body);
    expect((await post(one.id, { email: 'a@x.com', password: 'a-strong-password' })).status).toBe(
      201,
    );
    expect((await post(one.id, { email: 'b@x.com', password: 'a-strong-password' })).status).toBe(
      409,
    );
    expect((await post(two.id, { email: 'a@x.com', password: 'a-strong-password' })).status).toBe(
      409,
    );
    expect((await post(two.id, { email: 'c@x.com', password: 'short' })).status).toBe(422);
    expect(
      (await post(two.id, { email: 'c@x.com', password: 'a-strong-password', role: 'SUPER_ADMIN' }))
        .status,
    ).toBe(422);
    expect(
      (await post('b'.repeat(24), { email: 'd@x.com', password: 'a-strong-password' })).status,
    ).toBe(404);
  });

  it('parallel first-admin requests create exactly one admin', async () => {
    const t = await sa();
    const tenant = await makeTenant();
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        request(app)
          .post(`/api/v1/tenants/${tenant.id}/admin`)
          .set(auth(t))
          .send({ email: `p${i}@x.com`, password: 'a-strong-password' }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(await prisma.user.count({ where: { tenantId: tenant.id, role: 'ADMIN' } })).toBe(1);
  });
});

describe('GET /tenants/:id/branding (public)', () => {
  it('returns only the four branding fields without auth', async () => {
    const tenant = await makeTenant({ name: 'Kacchi', slogan: 'Yum', hqAddress: 'HQ 1' });
    const res = await request(app).get(`/api/v1/tenants/${tenant.id}/branding`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data).sort()).toEqual(['hqAddress', 'logoUrl', 'name', 'slogan']);
    expect(res.body.data).toMatchObject({ name: 'Kacchi', slogan: 'Yum', hqAddress: 'HQ 1' });
    expect(res.headers['cache-control']).toContain('max-age=60');
  });
  it('404 for unknown, malformed and inactive tenants', async () => {
    const dead = await makeTenant({ isActive: false });
    for (const id of ['a'.repeat(24), 'nope', dead.id]) {
      expect((await request(app).get(`/api/v1/tenants/${id}/branding`)).status, id).toBe(404);
    }
  });
});

describe('PATCH /tenants/:id', () => {
  it('toggles isActive; inactive tenant users cannot log in', async () => {
    const t = await sa();
    const tenant = await makeTenant();
    await makeUser('ADMIN', { tenantId: tenant.id, email: 'a@x.com' });
    const off = await request(app)
      .patch(`/api/v1/tenants/${tenant.id}`)
      .set(auth(t))
      .send({ isActive: false });
    expect(off.body.data.isActive).toBe(false);
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Tenant-Id', tenant.id)
      .send({ email: 'a@x.com', password: PASSWORD });
    expect(login.status).toBe(401);
    expect(
      (await request(app).patch(`/api/v1/tenants/${tenant.id}`).set(auth(t)).send({ name: 'x' }))
        .status,
    ).toBe(422);
  });
});
