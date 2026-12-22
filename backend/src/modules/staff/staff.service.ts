import type { BranchStatus, Prisma, StaffType } from '@prisma/client';
import type { RequestContext } from '../../lib/context.js';
import { requireTenantId } from '../../lib/context.js';
import { AppError, notFound } from '../../lib/errors.js';
import { isUniqueViolation } from '../../lib/objectId.js';
import { hashPassword } from '../../lib/password.js';
import { prisma } from '../../lib/prisma.js';
import { assertBranchActive } from '../branches/branches.service.js';
import type {
  CreateStaffInput,
  ListStaffQuery,
  ResetPasswordInput,
  TransferStaffInput,
  UpdateStaffInput,
} from './staff.schemas.js';

type BranchSummary = { id: string; name: string; status: BranchStatus };

export type StaffDto = {
  id: string;
  type: StaffType;
  name: string;
  phone: string | null;
  homeAddress: string | null;
  designation: string | null;
  notes: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  branch: BranchSummary;
  /** Login email for COUNTER staff; always null for GENERAL (they have no account). */
  email: string | null;
  canLogIn: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type StaffTransferDto = {
  id: string;
  from: { id: string; name: string };
  to: { id: string; name: string };
  at: Date;
};

export type StaffDetailDto = StaffDto & { transfers: StaffTransferDto[] };

// Never select passwordHash: the DTO is built from these fields only.
const staffInclude = {
  branch: { select: { id: true, name: true, status: true } },
  user: { select: { email: true } },
} satisfies Prisma.StaffProfileInclude;

type StaffRow = Prisma.StaffProfileGetPayload<{ include: typeof staffInclude }>;

const toDto = (s: StaffRow): StaffDto => ({
  id: s.id,
  type: s.type,
  name: s.name,
  phone: s.phone,
  homeAddress: s.homeAddress,
  designation: s.designation,
  notes: s.notes,
  avatarUrl: s.avatarUrl,
  isActive: s.isActive,
  branch: s.branch,
  email: s.user?.email ?? null,
  canLogIn: s.type === 'COUNTER' && s.isActive && s.user !== null,
  createdAt: s.createdAt,
  updatedAt: s.updatedAt,
});

const EMAIL_TAKEN = 'This email is already in use';
const emailConflict = (): AppError =>
  new AppError(409, 'CONFLICT', EMAIL_TAKEN, [{ path: 'credentials.email', message: EMAIL_TAKEN }]);

/** Other-tenant or unknown branch ids from a body are 404, never 403 (no existence leak). */
async function loadTenantBranch(tenantId: string, id: string): Promise<BranchSummary> {
  const branch = await prisma.branch.findFirst({
    where: { id, tenantId },
    select: { id: true, name: true, status: true },
  });
  if (!branch) throw notFound('Branch not found');
  return branch;
}

async function loadStaff(tenantId: string, id: string): Promise<StaffRow> {
  const staff = await prisma.staffProfile.findFirst({
    where: { id, tenantId },
    include: staffInclude,
  });
  if (!staff) throw notFound('Staff member not found');
  return staff;
}

export async function listStaff(
  ctx: RequestContext,
  query: ListStaffQuery,
): Promise<{ data: StaffDto[]; meta: { page: number; pageSize: number; total: number } }> {
  const tenantId = requireTenantId(ctx);
  if (query.branchId) await loadTenantBranch(tenantId, query.branchId);
  const where: Prisma.StaffProfileWhereInput = {
    tenantId,
    branchId: query.branchId,
    type: query.type,
    isActive: query.status === 'ALL' ? undefined : query.status === 'ACTIVE',
  };
  const [rows, total] = await Promise.all([
    prisma.staffProfile.findMany({
      where,
      include: staffInclude,
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.staffProfile.count({ where }),
  ]);
  return { data: rows.map(toDto), meta: { page: query.page, pageSize: query.pageSize, total } };
}

export async function getStaff(ctx: RequestContext, id: string): Promise<StaffDetailDto> {
  const tenantId = requireTenantId(ctx);
  const staff = await loadStaff(tenantId, id);
  const transfers = await prisma.staffTransfer.findMany({
    where: { staffId: id },
    orderBy: { at: 'desc' },
  });
  const branchIds = [...new Set(transfers.flatMap((t) => [t.fromBranchId, t.toBranchId]))];
  const branches = await prisma.branch.findMany({
    where: { id: { in: branchIds }, tenantId },
    select: { id: true, name: true },
  });
  const nameOf = new Map(branches.map((b) => [b.id, b.name]));
  return {
    ...toDto(staff),
    transfers: transfers.map((t) => ({
      id: t.id,
      from: { id: t.fromBranchId, name: nameOf.get(t.fromBranchId) ?? 'Unknown branch' },
      to: { id: t.toBranchId, name: nameOf.get(t.toBranchId) ?? 'Unknown branch' },
      at: t.at,
    })),
  };
}

/** COUNTER: User + profile in one transaction (both or neither). GENERAL: profile only, no User. */
export async function createStaff(ctx: RequestContext, input: CreateStaffInput): Promise<StaffDto> {
  const tenantId = requireTenantId(ctx);
  const branch = await loadTenantBranch(tenantId, input.branchId);
  assertBranchActive(branch);

  const { credentials, ...profile } = input;
  const login =
    input.type === 'COUNTER' && credentials
      ? { email: credentials.email, passwordHash: await hashPassword(credentials.password) }
      : null;
  if (
    login &&
    (await prisma.user.findUnique({ where: { email: login.email }, select: { id: true } }))
  ) {
    throw emailConflict();
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const user = login
        ? await tx.user.create({ data: { tenantId, role: 'COUNTER', ...login } })
        : null;
      return tx.staffProfile.create({
        data: { ...profile, tenantId, userId: user?.id ?? null },
        include: staffInclude,
      });
    });
    return toDto(created);
  } catch (e) {
    if (isUniqueViolation(e)) throw emailConflict();
    throw e;
  }
}

export async function updateStaff(
  ctx: RequestContext,
  id: string,
  input: UpdateStaffInput,
): Promise<StaffDto> {
  const tenantId = requireTenantId(ctx);
  await loadStaff(tenantId, id);
  return toDto(
    await prisma.staffProfile.update({ where: { id }, data: input, include: staffInclude }),
  );
}

/**
 * Moves staff to another branch of the same tenant and appends history. Orders keep their own
 * branchId and creator snapshot, so past attribution never changes (R-ST-4).
 */
export async function transferStaff(
  ctx: RequestContext,
  id: string,
  input: TransferStaffInput,
): Promise<StaffDetailDto> {
  const tenantId = requireTenantId(ctx);
  const staff = await loadStaff(tenantId, id);
  const target = await loadTenantBranch(tenantId, input.toBranchId);
  if (target.id === staff.branchId) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Staff member is already in this branch', [
      { path: 'toBranchId', message: 'Choose a different branch' },
    ]);
  }
  assertBranchActive(target);

  await prisma.$transaction(async (tx) => {
    // Conditional on the branch we read, so two concurrent transfers can't both record history.
    const moved = await tx.staffProfile.updateMany({
      where: { id, branchId: staff.branchId },
      data: { branchId: target.id },
    });
    if (moved.count !== 1) {
      throw new AppError(
        409,
        'CONFLICT',
        'Staff member was changed by someone else; reload and retry',
      );
    }
    await tx.staffTransfer.create({
      data: {
        staffId: id,
        fromBranchId: staff.branchId,
        toBranchId: target.id,
        byUserId: ctx.userId,
      },
    });
  });
  return getStaff(ctx, id);
}

/** Idempotent. For COUNTER the login is switched with the profile, so a deactivated counter is locked out at once. */
export async function setStaffActive(
  ctx: RequestContext,
  id: string,
  isActive: boolean,
): Promise<StaffDto> {
  const tenantId = requireTenantId(ctx);
  const staff = await loadStaff(tenantId, id);
  const updated = await prisma.$transaction(async (tx) => {
    if (staff.userId) await tx.user.update({ where: { id: staff.userId }, data: { isActive } });
    return tx.staffProfile.update({ where: { id }, data: { isActive }, include: staffInclude });
  });
  return toDto(updated);
}

export async function resetStaffPassword(
  ctx: RequestContext,
  id: string,
  input: ResetPasswordInput,
): Promise<{ ok: true }> {
  const tenantId = requireTenantId(ctx);
  const staff = await loadStaff(tenantId, id);
  if (!staff.userId) {
    throw new AppError(422, 'VALIDATION_ERROR', 'General staff have no login', [
      { path: 'password', message: 'Only counter staff have a password' },
    ]);
  }
  await prisma.user.update({
    where: { id: staff.userId },
    data: { passwordHash: await hashPassword(input.password) },
  });
  return { ok: true };
}
