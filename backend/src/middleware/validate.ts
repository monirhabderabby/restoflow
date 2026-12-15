import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../lib/errors.js';

type Source = 'body' | 'query';

/** Validates (and replaces) req.body / req.query with the parsed value. Schemas must be .strict(). */
export const validate =
  (schema: ZodType, source: Source = 'body'): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      throw new AppError(
        422,
        'VALIDATION_ERROR',
        'Validation failed',
        result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
    }
    if (source === 'body') req.body = result.data;
    else Object.defineProperty(req, 'query', { value: result.data, configurable: true });
    next();
  };
