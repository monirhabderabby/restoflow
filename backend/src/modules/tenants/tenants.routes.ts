import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as c from './tenants.controller.js';
import { createAdminSchema, createTenantSchema, updateTenantSchema } from './tenants.schemas.js';

export function tenantRoutes(): Router {
  const r = Router();
  // Public: only name/logo/HQ/slogan (restaurant-web boot).
  r.get('/:id/branding', c.branding);

  r.use(authenticate, requireRole('SUPER_ADMIN'));
  r.get('/', c.list);
  r.post('/', validate(createTenantSchema), c.create);
  r.get('/:id', c.get);
  r.patch('/:id', validate(updateTenantSchema), c.setActive);
  r.post('/:id/admin', validate(createAdminSchema), c.createAdmin);
  return r;
}
