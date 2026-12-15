import type { Request } from 'express';
import type { Role } from '@prisma/client';
import { AppError } from './errors.js';

export type RequestContext = {
  userId: string;
  role: Role;
  email: string;
  /** null only for SUPER_ADMIN */
  tenantId: string | null;
  /** COUNTER's current branch (derived from DB every request); null for others */
  branchId: string | null;
};

declare module 'express-serve-static-core' {
  interface Request {
    ctx?: RequestContext;
  }
}

export function getCtx(req: Request): RequestContext {
  if (!req.ctx) throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
  return req.ctx;
}

/** Tenant id for tenant-scoped handlers; SUPER_ADMIN has none and must never reach them. */
export function requireTenantId(ctx: RequestContext): string {
  if (!ctx.tenantId) throw new AppError(403, 'FORBIDDEN', 'Tenant context required');
  return ctx.tenantId;
}
