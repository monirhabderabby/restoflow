import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { branchScope } from '../../middleware/branchScope.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as c from './bookings.controller.js';
import {
  cancelBookingSchema,
  createBookingSchema,
  listBookingsQuery,
  updateBookingSchema,
} from './bookings.schemas.js';

/**
 * Mounted at /api/v1 (paths span /branches/... and /bookings/...), so guards are per route.
 * Bookings are COUNTER-only, own branch (spec §3, A-08): ADMIN and SUPER_ADMIN get 403.
 * No DELETE: bookings are cancelled, never removed.
 */
export function bookingRoutes(): Router {
  const r = Router();
  const counter = [authenticate, requireRole('COUNTER')];
  r.get(
    '/branches/:branchId/bookings',
    ...counter,
    branchScope('branchId'),
    validate(listBookingsQuery, 'query'),
    c.list,
  );
  r.post(
    '/branches/:branchId/bookings',
    ...counter,
    branchScope('branchId'),
    validate(createBookingSchema),
    c.create,
  );
  r.get('/bookings/:id', ...counter, c.get);
  r.patch('/bookings/:id', ...counter, validate(updateBookingSchema), c.update);
  r.post('/bookings/:id/seat', ...counter, c.seat);
  r.post('/bookings/:id/complete', ...counter, c.complete);
  r.post('/bookings/:id/cancel', ...counter, validate(cancelBookingSchema), c.cancel);
  return r;
}
