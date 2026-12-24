import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as c from './finance.controller.js';
import { financeSummaryQuery } from './finance.schemas.js';

/** Finance is ADMIN-only (R-ROLE-2); the branch in the query is ownership-checked in the service. */
export function financeRoutes(): Router {
  const r = Router();
  r.use(authenticate, requireRole('ADMIN'));
  r.get('/summary', validate(financeSummaryQuery, 'query'), c.summary);
  return r;
}
