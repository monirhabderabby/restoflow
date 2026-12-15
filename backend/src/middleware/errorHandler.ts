import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', 'Route not found'));
};

// Prisma transaction write-conflict -> 409
const isWriteConflict = (e: unknown): boolean =>
  typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2034';

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const reqId = (req as { id?: unknown }).id;
  if (err instanceof AppError) {
    res
      .status(err.status)
      .json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  if (isWriteConflict(err)) {
    res
      .status(409)
      .json({ error: { code: 'CONFLICT', message: 'Concurrent update, please retry' } });
    return;
  }
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Malformed JSON' } });
    return;
  }
  logger.error({ err, reqId }, 'unhandled error');
  res
    .status(500)
    .json({ error: { code: 'INTERNAL', message: 'Internal server error', requestId: reqId } });
};
