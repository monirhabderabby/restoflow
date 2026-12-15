import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

/** Counts only failed logins per IP+email (successes are skipped). */
export const createLoginLimiter = (max = 10) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: max,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req: Request) => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      return `${ipKeyGenerator(req.ip ?? '')}|${email}`;
    },
    handler: (_req, res) => {
      res
        .status(429)
        .json({ error: { code: 'RATE_LIMITED', message: 'Too many attempts, try later' } });
    },
  });
