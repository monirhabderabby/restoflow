import type { RequestHandler } from 'express';
import { COOKIE_NAME } from '../modules/auth/auth.cookie.js';
import { AppError } from '../lib/errors.js';
import { verifyToken } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';
import { resolveStaffLink } from '../modules/auth/auth.service.js';

export const TENANT_HEADER = 'x-tenant-id';

const unauth = () => new AppError(401, 'UNAUTHENTICATED', 'Authentication required');

function readToken(authorization: string | undefined, cookie: unknown): string | null {
  if (typeof cookie === 'string' && cookie) return cookie;
  if (authorization?.startsWith('Bearer ')) return authorization.slice(7);
  return null;
}

/**
 * Builds req.ctx from the token, re-loading the user from the DB every request so
 * deactivation / branch changes apply immediately. The token carries no tenant/branch claims.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const raw = readToken(req.headers.authorization, req.cookies?.[COOKIE_NAME]);
  const payload = raw ? verifyToken(raw) : null;
  if (!payload) throw unauth();

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: { tenant: { select: { isActive: true } } },
  });
  if (!user || !user.isActive || user.role !== payload.role) throw unauth();
  if (user.role !== 'SUPER_ADMIN') {
    if (!user.tenant?.isActive) throw unauth();
    if (req.header(TENANT_HEADER) !== user.tenantId) {
      throw new AppError(403, 'FORBIDDEN', 'Tenant mismatch');
    }
  }

  const staff = await resolveStaffLink(user);
  if (user.role === 'COUNTER' && !staff) {
    throw new AppError(403, 'FORBIDDEN', 'No active staff profile');
  }
  req.ctx = {
    userId: user.id,
    role: user.role,
    email: user.email,
    tenantId: user.tenantId,
    branchId: staff?.branchId ?? null,
  };
  next();
};
