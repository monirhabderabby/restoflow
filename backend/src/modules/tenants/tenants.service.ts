import type { Tenant } from '@prisma/client';
import { AppError, notFound } from '../../lib/errors.js';
import { isUniqueViolation } from '../../lib/objectId.js';
import { hashPassword } from '../../lib/password.js';
import { prisma } from '../../lib/prisma.js';
import type { CreateAdminInput, CreateTenantInput } from './tenants.schemas.js';

export type TenantDto = {
  id: string;
  name: string;
  subdomain: string;
  logoUrl: string;
  hqAddress: string;
  slogan: string | null;
  cutoffHour: number;
  isActive: boolean;
  createdAt: Date;
  adminCount: number;
  admin: { id: string; email: string } | null;
};

const toDto = (t: Tenant, admins: { id: string; email: string }[]): TenantDto => ({
  id: t.id,
  name: t.name,
  subdomain: t.subdomain,
  logoUrl: t.logoUrl,
  hqAddress: t.hqAddress,
  slogan: t.slogan,
  cutoffHour: t.cutoffHour,
  isActive: t.isActive,
  createdAt: t.createdAt,
  adminCount: admins.length,
  admin: admins[0] ?? null,
});

async function adminsOf(
  tenantIds: string[],
): Promise<Map<string, { id: string; email: string }[]>> {
  const rows = await prisma.user.findMany({
    where: { tenantId: { in: tenantIds }, role: 'ADMIN' },
    select: { id: true, email: true, tenantId: true },
  });
  const map = new Map<string, { id: string; email: string }[]>();
  for (const r of rows) {
    const list = map.get(r.tenantId ?? '') ?? [];
    list.push({ id: r.id, email: r.email });
    map.set(r.tenantId ?? '', list);
  }
  return map;
}

export async function listTenants(): Promise<TenantDto[]> {
  const tenants = await prisma.tenant.findMany({ orderBy: { createdAt: 'desc' } });
  const admins = await adminsOf(tenants.map((t) => t.id));
  return tenants.map((t) => toDto(t, admins.get(t.id) ?? []));
}

export async function getTenant(id: string): Promise<TenantDto> {
  const tenant = await prisma.tenant.findUnique({ where: { id } });
  if (!tenant) throw notFound('Tenant not found');
  return toDto(tenant, (await adminsOf([id])).get(id) ?? []);
}

export async function createTenant(input: CreateTenantInput): Promise<TenantDto> {
  try {
    const tenant = await prisma.tenant.create({ data: input });
    return toDto(tenant, []);
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError(409, 'CONFLICT', 'Subdomain is already taken');
    throw e;
  }
}

export async function setTenantActive(id: string, isActive: boolean): Promise<TenantDto> {
  await getTenant(id);
  await prisma.tenant.update({ where: { id }, data: { isActive } });
  return getTenant(id);
}

/** Creates the tenant's first (and only) ADMIN. Never returns credential material. */
export async function createInitialAdmin(
  tenantId: string,
  input: CreateAdminInput,
): Promise<{ id: string; email: string; role: 'ADMIN'; tenantId: string }> {
  await getTenant(tenantId);
  const passwordHash = await hashPassword(input.password);
  try {
    const user = await prisma.$transaction(async (tx) => {
      // Touch the tenant so concurrent "first admin" requests conflict and serialize.
      await tx.tenant.update({ where: { id: tenantId }, data: { updatedAt: new Date() } });
      if ((await tx.user.count({ where: { tenantId, role: 'ADMIN' } })) > 0) {
        throw new AppError(409, 'CONFLICT', 'This tenant already has an admin');
      }
      return tx.user.create({
        data: { tenantId, role: 'ADMIN', email: input.email, passwordHash },
      });
    });
    return { id: user.id, email: user.email, role: 'ADMIN', tenantId };
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError(409, 'CONFLICT', 'Email is already in use');
    throw e;
  }
}

export async function getBranding(
  id: string,
): Promise<{ name: string; logoUrl: string; hqAddress: string; slogan: string | null }> {
  const t = await prisma.tenant.findUnique({ where: { id } });
  if (!t || !t.isActive) throw notFound('Restaurant not found');
  return { name: t.name, logoUrl: t.logoUrl, hqAddress: t.hqAddress, slogan: t.slogan };
}
