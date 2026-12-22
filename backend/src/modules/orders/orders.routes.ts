import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { branchScope } from '../../middleware/branchScope.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as c from './orders.controller.js';
import { createOrderSchema, searchOrdersSchema, reasonSchema } from './orders.schemas.js';

/**
 * Mounted at /api/v1 (paths span /branches/... and /orders/...), so guards are per route.
 * POS, receipts and void are COUNTER-only (own branch). Q-005: ADMIN may also search, read and
 * refund any order of the tenant (search is read-only; the admin Orders page uses it to find a refund). No PUT/PATCH/DELETE: orders are never edited or deleted.
 */
export function orderRoutes(): Router {
  const r = Router();
  const counter = [authenticate, requireRole('COUNTER')];
  const counterOrAdmin = [authenticate, requireRole('ADMIN', 'COUNTER')];
  r.post(
    '/branches/:branchId/orders',
    ...counter,
    branchScope('branchId'),
    validate(createOrderSchema),
    c.create,
  );
  r.post('/orders/search', ...counterOrAdmin, validate(searchOrdersSchema), c.search);
  r.get('/orders/:id', ...counterOrAdmin, c.get);
  r.post('/orders/:id/void', ...counter, validate(reasonSchema), c.voidOrder);
  r.post('/orders/:id/refund', ...counterOrAdmin, validate(reasonSchema), c.refund);
  return r;
}
