import type { Role, User } from '@prisma/client';
import { AppError } from '../../lib/errors.js';
import { signToken } from '../../lib/jwt.js';
import { DUMMY_HASH, verifyPassword } from '../../lib/password.js';
import { prisma } from '../../lib/prisma.js';
import type { LoginInput } from './auth.schemas.js';

export type UserDto = {
  id: string;
  role: Role;
  email: string;
  tenantId: string | null;
  branchId: string | null;
  name: string | null;
};

const invalidCredentials = () =>
  new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
const OBJECT_ID = /^[a-f0-9]{24}$/i;

export type StaffLink = { branchId: string; name: string };

/**
 * A COUNTER's branch always comes from its StaffProfile in the DB, never the token, so a
 * transfer or deactivation takes effect on the next request. Returns null for other roles and
 * for a COUNTER without an active profile (callers reject that).
 */
export async function resolveStaffLink(
  user: Pick<User, 'id' | 'role' | 'tenantId'>,
): Promise<StaffLink | null> {
  if (user.role !== 'COUNTER' || !user.tenantId) return null;
  const profile = await prisma.staffProfile.findFirst({
    // Tenant match is defence in depth: profiles are created with the user's own tenant.
    where: { userId: user.id, tenantId: user.tenantId },
    select: { branchId: true, name: true, isActive: true },
  });
  return profile?.isActive ? { branchId: profile.branchId, name: profile.name } : null;
}

export function toUserDto(user: User, staff: StaffLink | null): UserDto {
  return {
    id: user.id,
    role: user.role,
    email: user.email,
    tenantId: user.tenantId,
    branchId: staff?.branchId ?? null,
    name: staff?.name ?? null,
  };
}

export async function login(
  input: LoginInput,
  tenantHeader: string | undefined,
): Promise<{ user: UserDto; token: string; expiresAt: Date }> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: { tenant: { select: { isActive: true } } },
  });
  // Always run one bcrypt comparison so unknown emails cost the same as wrong passwords.
  const passwordOk = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !passwordOk || !user.isActive) throw invalidCredentials();

  if (tenantHeader) {
    // Restaurant deployment: the user must belong to exactly this tenant.
    if (!OBJECT_ID.test(tenantHeader) || user.tenantId !== tenantHeader) throw invalidCredentials();
  } else if (user.role !== 'SUPER_ADMIN') {
    // No tenant context: only the platform owner may log in.
    throw invalidCredentials();
  }
  if (user.role !== 'SUPER_ADMIN' && !user.tenant?.isActive) throw invalidCredentials();

  const staff = await resolveStaffLink(user);
  // A COUNTER without an active staff profile has no branch to work in.
  if (user.role === 'COUNTER' && !staff) throw invalidCredentials();

  const { token, expiresAt } = signToken({ sub: user.id, role: user.role });
  return { user: toUserDto(user, staff), token, expiresAt };
}
