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

/**
 * A COUNTER's branch always comes from the DB, never the token.
 * TODO(T05): read StaffProfile.branchId (and reject inactive/missing profiles).
 */
export async function resolveBranchId(user: Pick<User, 'id' | 'role'>): Promise<string | null> {
  void user;
  return null;
}

export async function toUserDto(user: User): Promise<UserDto> {
  return {
    id: user.id,
    role: user.role,
    email: user.email,
    tenantId: user.tenantId,
    branchId: await resolveBranchId(user),
    name: null, // TODO(T05): StaffProfile.name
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

  const { token, expiresAt } = signToken({ sub: user.id, role: user.role });
  return { user: await toUserDto(user), token, expiresAt };
}
