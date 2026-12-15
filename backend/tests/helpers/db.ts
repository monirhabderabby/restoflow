import type { Branch, Role, Tenant, User } from '@prisma/client';
import { hashPassword } from '../../src/lib/password.js';
import { prisma } from '../../src/lib/prisma.js';

export const PASSWORD = 'Sup3r-secret-pass';
// bcrypt cost 12 is slow; hash once and reuse for fixtures.
let cachedHash: string | undefined;
const hash = async (): Promise<string> => (cachedHash ??= await hashPassword(PASSWORD));

export async function resetDb(): Promise<void> {
  await prisma.branch.deleteMany();
  await prisma.user.deleteMany();
  await prisma.tenant.deleteMany();
}

let counter = 0;
export async function makeTenant(overrides: Partial<Tenant> = {}): Promise<Tenant> {
  counter += 1;
  return prisma.tenant.create({
    data: {
      name: `Tenant ${counter}`,
      subdomain: `tenant-${counter}-${Date.now()}`,
      logoUrl: 'https://files.edgestore.dev/logo.png',
      hqAddress: 'Dhaka',
      ...overrides,
    },
  });
}

export async function makeUser(
  role: Role,
  opts: { tenantId?: string | null; email?: string; isActive?: boolean } = {},
): Promise<User> {
  counter += 1;
  return prisma.user.create({
    data: {
      role,
      tenantId: role === 'SUPER_ADMIN' ? null : (opts.tenantId ?? null),
      email: opts.email ?? `user${counter}-${Date.now()}@example.com`,
      passwordHash: await hash(),
      isActive: opts.isActive ?? true,
    },
  });
}

export async function makeBranch(
  tenantId: string,
  overrides: Partial<Branch> = {},
): Promise<Branch> {
  counter += 1;
  return prisma.branch.create({
    data: {
      tenantId,
      name: `Branch ${counter}`,
      address: 'Dhaka',
      receiptPrefix: `B${String.fromCharCode(65 + (counter % 26))}${String.fromCharCode(65 + (Math.floor(counter / 26) % 26))}`,
      ...overrides,
    },
  });
}
