import type { Request, RequestHandler } from 'express';
import { getCtx, type RequestContext } from '../lib/context.js';
import { forbidden, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

export type BranchRef = { id: string; tenantId: string };

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * Central branch authorization.
 * - other tenant's branch -> 404 (don't leak existence)
 * - SUPER_ADMIN -> 403 (no tenant data access)
 * - ADMIN -> any branch of own tenant (archived included: still reportable)
 * - COUNTER -> only own branch, otherwise 403
 */
export function assertBranchAccess(ctx: RequestContext, branch: BranchRef | null): BranchRef {
  if (ctx.role === 'SUPER_ADMIN') throw forbidden();
  if (!branch || branch.tenantId !== ctx.tenantId) throw notFound('Branch not found');
  if (ctx.role === 'COUNTER' && branch.id !== ctx.branchId) throw forbidden('Branch not permitted');
  return branch;
}

export type BranchLoader = (branchId: string) => Promise<BranchRef | null>;

export const loadBranchRef: BranchLoader = (id) =>
  OBJECT_ID.test(id)
    ? prisma.branch.findUnique({ where: { id }, select: { id: true, tenantId: true } })
    : Promise.resolve(null);

/** Guards any route with a branch id in `req.params[param]`; the loader is injectable for tests. */
export const branchScope =
  (param = 'branchId', load: BranchLoader = loadBranchRef): RequestHandler =>
  async (req: Request, _res, next) => {
    const id = req.params[param];
    const branch = typeof id === 'string' ? await load(id) : null;
    assertBranchAccess(getCtx(req), branch);
    next();
  };
