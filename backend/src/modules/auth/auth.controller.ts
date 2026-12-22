import type { Request, Response } from 'express';
import { getCtx } from '../../lib/context.js';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { TENANT_HEADER } from '../../middleware/authenticate.js';
import { clearAuthCookie, setAuthCookie } from './auth.cookie.js';
import type { LoginInput } from './auth.schemas.js';
import * as service from './auth.service.js';

export async function login(req: Request, res: Response): Promise<void> {
  const result = await service.login(req.body as LoginInput, req.header(TENANT_HEADER));
  setAuthCookie(res, result.token, result.expiresAt);
  res.json({ data: { user: result.user } });
}

export function logout(_req: Request, res: Response): void {
  clearAuthCookie(res);
  res.json({ data: { ok: true } });
}

export async function me(req: Request, res: Response): Promise<void> {
  const ctx = getCtx(req);
  const user = await prisma.user.findUnique({ where: { id: ctx.userId } });
  if (!user) throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
  res.json({ data: { user: service.toUserDto(user, await service.resolveStaffLink(user)) } });
}
