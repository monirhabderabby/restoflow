import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { createLoginLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './auth.controller.js';
import { loginSchema } from './auth.schemas.js';

export function authRoutes(opts: { loginMaxAttempts?: number } = {}): Router {
  const r = Router();
  r.post(
    '/login',
    validate(loginSchema),
    createLoginLimiter(opts.loginMaxAttempts),
    controller.login,
  );
  r.post('/logout', controller.logout);
  r.get('/me', authenticate, controller.me);
  return r;
}
