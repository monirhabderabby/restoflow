import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as c from './tenant-settings.controller.js';
import { updateSettingsSchema } from './tenant-settings.schemas.js';

/** Own-tenant settings (A-04: ADMIN configures the business-day cutoff). */
export function tenantSettingsRoutes(): Router {
  const r = Router();
  r.use(authenticate, requireRole('ADMIN'));
  r.get('/', c.get);
  r.patch('/', validate(updateSettingsSchema), c.update);
  return r;
}
