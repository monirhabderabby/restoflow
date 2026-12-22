import type { Branch, BranchStatus } from '@prisma/client';
import type { RequestContext } from '../../lib/context.js';
import { requireTenantId } from '../../lib/context.js';
import { AppError } from '../../lib/errors.js';
import { isUniqueViolation } from '../../lib/objectId.js';
import { prisma } from '../../lib/prisma.js';
import { assertBranchAccess } from '../../middleware/branchScope.js';
import type {
  CreateBranchInput,
  ListBranchesQuery,
  UpdateBranchInput,
} from './branches.schemas.js';

export type BranchDto = {
  id: string;
  name: string;
  address: string;
  phone: string | null;
  receiptPrefix: string;
  status: BranchStatus;
  archivedAt: Date | null;
  createdAt: Date;
  /** Active staff currently assigned to the branch (T05). */
  staffCount: number;
};

const toDto = (b: Branch, staffCount: number): BranchDto => ({
  id: b.id,
  name: b.name,
  address: b.address,
  phone: b.phone,
  receiptPrefix: b.receiptPrefix,
  status: b.status,
  archivedAt: b.archivedAt,
  createdAt: b.createdAt,
  staffCount,
});

async function activeStaffCounts(branchIds: string[]): Promise<Map<string, number>> {
  if (branchIds.length === 0) return new Map();
  const groups = await prisma.staffProfile.groupBy({
    by: ['branchId'],
    where: { branchId: { in: branchIds }, isActive: true },
    _count: { _all: true },
  });
  return new Map(groups.map((g) => [g.branchId, g._count._all]));
}

async function withCounts(rows: Branch[]): Promise<BranchDto[]> {
  const counts = await activeStaffCounts(rows.map((b) => b.id));
  return rows.map((b) => toDto(b, counts.get(b.id) ?? 0));
}

async function withCount(b: Branch): Promise<BranchDto> {
  const [dto] = await withCounts([b]);
  // withCounts maps 1:1, so the first element always exists.
  return dto ?? toDto(b, 0);
}

/** Used by order/booking creation (T07/T09): archived branches accept no new activity. */
export function assertBranchActive(branch: Pick<Branch, 'status'>): void {
  if (branch.status !== 'ACTIVE') {
    throw new AppError(409, 'BRANCH_ARCHIVED', 'This branch is archived');
  }
}

/** Loads a branch and applies tenant (404) / counter-branch (403) rules. */
async function loadAccessible(ctx: RequestContext, id: string): Promise<Branch> {
  const branch = await prisma.branch.findUnique({ where: { id } });
  assertBranchAccess(ctx, branch);
  // assertBranchAccess throws for null; the narrowing is for the compiler.
  if (!branch) throw new AppError(404, 'NOT_FOUND', 'Branch not found');
  return branch;
}

export async function listBranches(
  ctx: RequestContext,
  query: ListBranchesQuery,
): Promise<BranchDto[]> {
  const tenantId = requireTenantId(ctx);
  const status = query.status === 'ALL' ? undefined : query.status;
  if (ctx.role === 'COUNTER') {
    if (!ctx.branchId) return [];
    const own = await prisma.branch.findFirst({ where: { id: ctx.branchId, tenantId, status } });
    return own ? withCounts([own]) : [];
  }
  const rows = await prisma.branch.findMany({
    where: { tenantId, status },
    orderBy: [{ status: 'asc' }, { name: 'asc' }],
  });
  return withCounts(rows);
}

export async function getBranch(ctx: RequestContext, id: string): Promise<BranchDto> {
  return withCount(await loadAccessible(ctx, id));
}

/** Case-insensitive duplicate check gives a friendly 409; the unique index is the real guarantee. */
const NAME_TAKEN = 'A branch with this name already exists';
const PREFIX_TAKEN = 'This receipt prefix is already used by another branch';
const nameConflict = (): AppError =>
  new AppError(409, 'CONFLICT', NAME_TAKEN, [{ path: 'name', message: NAME_TAKEN }]);
const prefixConflict = (): AppError =>
  new AppError(409, 'CONFLICT', PREFIX_TAKEN, [{ path: 'receiptPrefix', message: PREFIX_TAKEN }]);

async function assertNameFree(tenantId: string, name: string, exceptId?: string): Promise<void> {
  const clash = await prisma.branch.findFirst({
    where: {
      tenantId,
      name: { equals: name, mode: 'insensitive' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (clash) throw nameConflict();
}

function uniqueConflict(e: unknown): AppError | null {
  if (!isUniqueViolation(e)) return null;
  const target = String((e as { meta?: { target?: unknown } }).meta?.target ?? '');
  return target.includes('receiptPrefix') ? prefixConflict() : nameConflict();
}

export async function createBranch(
  ctx: RequestContext,
  input: CreateBranchInput,
): Promise<BranchDto> {
  const tenantId = requireTenantId(ctx);
  await assertNameFree(tenantId, input.name);
  const prefixTaken = await prisma.branch.findFirst({
    where: { tenantId, receiptPrefix: input.receiptPrefix },
    select: { id: true },
  });
  if (prefixTaken) throw prefixConflict();
  try {
    return toDto(await prisma.branch.create({ data: { ...input, tenantId } }), 0);
  } catch (e) {
    throw uniqueConflict(e) ?? e;
  }
}

export async function updateBranch(
  ctx: RequestContext,
  id: string,
  input: UpdateBranchInput,
): Promise<BranchDto> {
  const branch = await loadAccessible(ctx, id);
  if (input.name !== undefined) await assertNameFree(branch.tenantId, input.name, id);
  try {
    return withCount(await prisma.branch.update({ where: { id }, data: input }));
  } catch (e) {
    throw uniqueConflict(e) ?? e;
  }
}

/** Idempotent: archiving an archived branch keeps its original archivedAt. */
export async function setBranchArchived(
  ctx: RequestContext,
  id: string,
  archived: boolean,
): Promise<BranchDto> {
  const branch = await loadAccessible(ctx, id);
  const target: BranchStatus = archived ? 'ARCHIVED' : 'ACTIVE';
  if (branch.status === target) return withCount(branch);
  const updated = await prisma.branch.update({
    where: { id },
    data: { status: target, archivedAt: archived ? new Date() : null },
  });
  return withCount(updated);
}
