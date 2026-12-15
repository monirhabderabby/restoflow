import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/password.js';

/** Idempotent: creates the SUPER_ADMIN if no user has that email. Returns true if created. */
export async function seedSuperAdmin(
  prisma: PrismaClient,
  email: string,
  password: string,
): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (password.length < 10) throw new Error('Super admin password must be at least 10 characters');
  const existing = await prisma.user.findUnique({ where: { email: normalized } });
  if (existing) return false;
  await prisma.user.create({
    data: {
      email: normalized,
      role: 'SUPER_ADMIN',
      tenantId: null,
      passwordHash: await hashPassword(password),
    },
  });
  return true;
}

if (process.argv[1]?.endsWith('seed.ts')) {
  const email = process.env.SEED_SUPER_ADMIN_EMAIL;
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD;
  if (!email || !password) {
    console.error('Set SEED_SUPER_ADMIN_EMAIL and SEED_SUPER_ADMIN_PASSWORD');
    process.exit(1);
  }
  const prisma = new PrismaClient();
  seedSuperAdmin(prisma, email, password)
    .then((created) => console.log(created ? 'Super admin created' : 'Super admin already exists'))
    .finally(() => prisma.$disconnect());
}
