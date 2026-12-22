import type { Express } from 'express';
import request from 'supertest';
import { PASSWORD, makeBranch, makeTenant, makeUser } from './db.js';

export type Headers = Record<string, string>;

/** Logs in through the real endpoint and returns Bearer + tenant headers for later calls. */
export async function loginHeaders(
  app: Express,
  email: string,
  password: string,
  tenantId?: string,
): Promise<Headers> {
  const req = request(app).post('/api/v1/auth/login');
  if (tenantId) req.set('X-Tenant-Id', tenantId);
  const res = await req.send({ email, password });
  if (res.status !== 200) throw new Error(`login ${email} -> ${res.status}`);
  const token = /rf_token=([^;]+)/.exec(String(res.headers['set-cookie']))?.[1] ?? '';
  return { Authorization: `Bearer ${token}`, ...(tenantId ? { 'X-Tenant-Id': tenantId } : {}) };
}

/** A tenant with one active branch, an ADMIN session and a COUNTER session for that branch. */
export async function tenantFixture(app: Express): Promise<{
  tenantId: string;
  branchId: string;
  admin: Headers;
  counter: Headers;
}> {
  const tenant = await makeTenant();
  const branch = await makeBranch(tenant.id);
  const admin = await makeUser('ADMIN', { tenantId: tenant.id });
  const counter = await makeUser('COUNTER', { tenantId: tenant.id, branchId: branch.id });
  return {
    tenantId: tenant.id,
    branchId: branch.id,
    admin: await loginHeaders(app, admin.email, PASSWORD, tenant.id),
    counter: await loginHeaders(app, counter.email, PASSWORD, tenant.id),
  };
}

export async function superAdminHeaders(app: Express): Promise<Headers> {
  const sa = await makeUser('SUPER_ADMIN');
  return loginHeaders(app, sa.email, PASSWORD);
}
