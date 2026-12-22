import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as c from './menu.controller.js';
import {
  categoriesQuery,
  createMenuItemSchema,
  listMenuQuery,
  updateMenuItemSchema,
} from './menu.schemas.js';

/** Reads: ADMIN (all items) and COUNTER (active only). Writes: ADMIN only. */
export function menuRoutes(): Router {
  const r = Router();
  r.use(authenticate);
  r.get('/', requireRole('ADMIN', 'COUNTER'), validate(listMenuQuery, 'query'), c.list);
  r.get(
    '/categories',
    requireRole('ADMIN', 'COUNTER'),
    validate(categoriesQuery, 'query'),
    c.categories,
  );
  r.post('/', requireRole('ADMIN'), validate(createMenuItemSchema), c.create);
  r.patch('/:id', requireRole('ADMIN'), validate(updateMenuItemSchema), c.update);
  return r;
}
