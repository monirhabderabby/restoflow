import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import { getCtx } from '../../src/lib/context.js';
import { authenticate } from '../../src/middleware/authenticate.js';
import {
  assertBranchAccess,
  branchScope,
  type BranchRef,
} from '../../src/middleware/branchScope.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { requireRole } from '../../src/middleware/requireRole.js';

/** Test-only app that composes the guards the way feature modules will. */
export function createGuardApp(branches: BranchRef[], counterBranchId?: string): Express {
  const app = express();
  app.use(cookieParser());
  app.get(
    '/admin-only',
    authenticate,
    requireRole('ADMIN'),
    (_req, res) => void res.json({ ok: true }),
  );
  app.get(
    '/sa-only',
    authenticate,
    requireRole('SUPER_ADMIN'),
    (_req, res) => void res.json({ ok: true }),
  );
  app.get(
    '/branches/:branchId',
    authenticate,
    requireRole('ADMIN', 'COUNTER'),
    branchScope('branchId', async (id) => branches.find((b) => b.id === id) ?? null),
    (req, res) => void res.json({ ok: true, ctx: getCtx(req) }),
  );
  app.get('/whoami', authenticate, (req, res) => void res.json(getCtx(req)));
  void assertBranchAccess;
  void counterBranchId;
  app.use(errorHandler);
  return app;
}
