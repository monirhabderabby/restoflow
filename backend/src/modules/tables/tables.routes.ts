import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { branchScope } from '../../middleware/branchScope.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as c from './tables.controller.js';
import { createTableSchema, listTablesQuery, updateTableSchema } from './tables.schemas.js';

/**
 * Mounted at /api/v1 because its paths span two prefixes, so guards are per route
 * (a router-wide authenticate would also catch /auth/login). ADMIN: any branch of the
 * tenant; COUNTER: own branch only ("admin or counter setup", spec 4.6). No DELETE.
 */
export function tableRoutes(): Router {
  const r = Router();
  const guard = [authenticate, requireRole('ADMIN', 'COUNTER')];
  r.get(
    '/branches/:branchId/tables',
    ...guard,
    branchScope('branchId'),
    validate(listTablesQuery, 'query'),
    c.list,
  );
  r.post(
    '/branches/:branchId/tables',
    ...guard,
    branchScope('branchId'),
    validate(createTableSchema),
    c.create,
  );
  r.patch('/tables/:id', ...guard, validate(updateTableSchema), c.update);
  return r;
}
