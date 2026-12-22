import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as c from './tenant-settings.controller.js';
import { updateSettingsSchema } from './tenant-settings.schemas.js';

/**
 * Own-tenant settings (A-04: ADMIN configures the business-day cutoff). COUNTER may read them
 * (T09): the bookings day view and the POS need the cutoff to know which business day it is.
 */
export function tenantSettingsRoutes(): Router {
  const r = Router();
  r.use(authenticate);
  r.get('/', requireRole('ADMIN', 'COUNTER'), c.get);
  r.patch('/', requireRole('ADMIN'), validate(updateSettingsSchema), c.update);
  return r;
}
