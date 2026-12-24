import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { asyncHandler } from './lib/asyncHandler.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { branchRoutes } from './modules/branches/branches.routes.js';
import { financeRoutes } from './modules/finance/finance.routes.js';
import { menuRoutes } from './modules/menu/menu.routes.js';
import { staffRoutes } from './modules/staff/staff.routes.js';
import { tableRoutes } from './modules/tables/tables.routes.js';
import { bookingRoutes } from './modules/bookings/bookings.routes.js';
import { orderRoutes } from './modules/orders/orders.routes.js';
import { tenantSettingsRoutes } from './modules/tenant-settings/tenant-settings.routes.js';
import { tenantRoutes } from './modules/tenants/tenants.routes.js';

export type AppOptions = { loginMaxAttempts?: number };

export function createApp(opts: AppOptions = {}): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(pinoHttp({ logger }));
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get(
    '/api/v1/health',
    asyncHandler(async (_req, res) => {
      try {
        await prisma.$runCommandRaw({ ping: 1 });
        res.json({ data: { status: 'ok' } });
      } catch {
        res.status(503).json({ error: { code: 'INTERNAL', message: 'Database unavailable' } });
      }
    }),
  );

  app.use('/api/v1/auth', authRoutes({ loginMaxAttempts: opts.loginMaxAttempts }));
  app.use('/api/v1/tenants', tenantRoutes());
  app.use('/api/v1/tenant/settings', tenantSettingsRoutes());
  // Before the branches router: /branches/:branchId/tables must reach the tables module.
  app.use('/api/v1', tableRoutes());
  app.use('/api/v1', orderRoutes());
  app.use('/api/v1', bookingRoutes());
  app.use('/api/v1/finance', financeRoutes());
  app.use('/api/v1/branches', branchRoutes());
  app.use('/api/v1/staff', staffRoutes());
  app.use('/api/v1/menu-items', menuRoutes());

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
