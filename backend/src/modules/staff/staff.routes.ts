import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as c from './staff.controller.js';
import {
  createStaffSchema,
  listStaffQuery,
  resetPasswordSchema,
  transferStaffSchema,
  updateStaffSchema,
} from './staff.schemas.js';

/** ADMIN only (COUNTER and SUPER_ADMIN -> 403). Staff ownership is checked in the service. */
export function staffRoutes(): Router {
  const r = Router();
  r.use(authenticate, requireRole('ADMIN'));
  r.get('/', validate(listStaffQuery, 'query'), c.list);
  r.post('/', validate(createStaffSchema), c.create);
  r.get('/:id', c.get);
  r.patch('/:id', validate(updateStaffSchema), c.update);
  r.post('/:id/transfer', validate(transferStaffSchema), c.transfer);
  r.post('/:id/activate', c.activate);
  r.post('/:id/deactivate', c.deactivate);
  r.post('/:id/reset-password', validate(resetPasswordSchema), c.resetPassword);
  return r;
}
