import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { branchScope } from '../../middleware/branchScope.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as c from './branches.controller.js';
import { createBranchSchema, listBranchesQuery, updateBranchSchema } from './branches.schemas.js';

export function branchRoutes(): Router {
  const r = Router();
  r.use(authenticate);
  r.get('/', requireRole('ADMIN', 'COUNTER'), validate(listBranchesQuery, 'query'), c.list);
  r.post('/', requireRole('ADMIN'), validate(createBranchSchema), c.create);
  r.get('/:id', requireRole('ADMIN', 'COUNTER'), branchScope('id'), c.get);
  r.patch('/:id', requireRole('ADMIN'), branchScope('id'), validate(updateBranchSchema), c.update);
  r.post('/:id/archive', requireRole('ADMIN'), branchScope('id'), c.archive);
  r.post('/:id/unarchive', requireRole('ADMIN'), branchScope('id'), c.unarchive);
  return r;
}
