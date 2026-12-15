import type { RequestHandler } from 'express';
import type { Role } from '@prisma/client';
import { getCtx } from '../lib/context.js';
import { forbidden } from '../lib/errors.js';

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!roles.includes(getCtx(req).role)) throw forbidden('Insufficient role');
    next();
  };
