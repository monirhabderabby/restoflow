import type { DiningTable } from '@prisma/client';
import type { RequestContext } from '../../lib/context.js';
import { AppError, notFound } from '../../lib/errors.js';
import { isUniqueViolation } from '../../lib/objectId.js';
import { prisma } from '../../lib/prisma.js';
import { assertBranchAccess } from '../../middleware/branchScope.js';
import { assertBranchActive } from '../branches/branches.service.js';
import type { CreateTableInput, UpdateTableInput } from './tables.schemas.js';

export type TableDto = {
  id: string;
  branchId: string;
  code: string;
  capacity: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const toDto = (t: DiningTable): TableDto => ({
  id: t.id,
  branchId: t.branchId,
  code: t.code,
  capacity: t.capacity,
  isActive: t.isActive,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});

const CODE_TAKEN = 'This branch already has a table with this code';
const codeConflict = (): AppError =>
  new AppError(409, 'CONFLICT', CODE_TAKEN, [{ path: 'code', message: CODE_TAKEN }]);

/** T2 before T10 (natural order), which is how staff read table numbers. */
const byCode = (a: DiningTable, b: DiningTable): number =>
  a.code.localeCompare(b.code, 'en', { numeric: true });

/** Branch access (tenant 404 / counter 403) is already enforced by branchScope on this route. */
export async function listTables(branchId: string): Promise<TableDto[]> {
  const rows = await prisma.diningTable.findMany({ where: { branchId } });
  return rows.sort(byCode).map(toDto);
}

export async function createTable(
  ctx: RequestContext,
  branchId: string,
  input: CreateTableInput,
): Promise<TableDto> {
  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  assertBranchAccess(ctx, branch);
  if (!branch) throw notFound('Branch not found');
  // Archived branches take no new bookings, so they get no new tables either.
  assertBranchActive(branch);
  try {
    return toDto(await prisma.diningTable.create({ data: { ...input, branchId } }));
  } catch (e) {
    if (isUniqueViolation(e)) throw codeConflict();
    throw e;
  }
}

export async function updateTable(
  ctx: RequestContext,
  id: string,
  input: UpdateTableInput,
): Promise<TableDto> {
  const table = await prisma.diningTable.findUnique({
    where: { id },
    include: { branch: { select: { id: true, tenantId: true } } },
  });
  if (!table) throw notFound('Table not found');
  // Other tenant -> 404; a counter editing another branch's table -> 403.
  assertBranchAccess(ctx, table.branch);
  try {
    return toDto(await prisma.diningTable.update({ where: { id }, data: input }));
  } catch (e) {
    if (isUniqueViolation(e)) throw codeConflict();
    throw e;
  }
}
