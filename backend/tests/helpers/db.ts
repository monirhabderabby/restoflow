import type { Branch, Role, Tenant, User } from '@prisma/client';
import { hashPassword } from '../../src/lib/password.js';
import { prisma } from '../../src/lib/prisma.js';

export const PASSWORD = 'Sup3r-secret-pass';
// bcrypt cost 12 is slow; hash once and reuse for fixtures.
let cachedHash: string | undefined;
const hash = async (): Promise<string> => (cachedHash ??= await hashPassword(PASSWORD));

export async function resetDb(): Promise<void> {
  await prisma.order.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.receiptCounter.deleteMany();
  await prisma.diningTable.deleteMany();
  await prisma.menuItem.deleteMany();
  await prisma.staffTransfer.deleteMany();
  await prisma.staffProfile.deleteMany();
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

/**
 * A COUNTER only works with an active StaffProfile (T05), so one is created alongside it:
 * in `branchId` when given, otherwise in a fresh branch of the tenant.
 */
export async function makeUser(
  role: Role,
  opts: { tenantId?: string | null; email?: string; isActive?: boolean; branchId?: string } = {},
): Promise<User> {
  counter += 1;
  const user = await prisma.user.create({
    data: {
      role,
      tenantId: role === 'SUPER_ADMIN' ? null : (opts.tenantId ?? null),
      email: opts.email ?? `user${counter}-${Date.now()}@example.com`,
      passwordHash: await hash(),
      isActive: opts.isActive ?? true,
    },
  });
  if (role === 'COUNTER' && user.tenantId) {
    const branchId = opts.branchId ?? (await makeBranch(user.tenantId)).id;
    await prisma.staffProfile.create({
      data: {
        tenantId: user.tenantId,
        branchId,
        type: 'COUNTER',
        name: `Counter ${counter}`,
        userId: user.id,
        isActive: user.isActive,
      },
    });
  }
  return user;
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
