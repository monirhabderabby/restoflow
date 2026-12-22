import type { Request, Response } from 'express';
import { getCtx } from '../../lib/context.js';
import { AppError } from '../../lib/errors.js';
import { parseObjectId } from '../../lib/objectId.js';
import {
  IDEMPOTENCY_KEY,
  type CreateOrderInput,
  type ListOrdersQuery,
  type ReasonInput,
} from './orders.schemas.js';
import * as service from './orders.service.js';

function idempotencyKey(req: Request): string | null {
  const key = req.header('idempotency-key');
  if (key === undefined) return null;
  if (!IDEMPOTENCY_KEY.test(key)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Validation failed', [
      { path: 'Idempotency-Key', message: 'Use 8-100 letters, digits, "-" or "_"' },
    ]);
  }
  return key;
}

export async function create(req: Request, res: Response): Promise<void> {
  const { order, replayed } = await service.checkout(
    getCtx(req),
    parseObjectId(req.params.branchId),
    req.body as CreateOrderInput,
    idempotencyKey(req),
  );
  res.status(replayed ? 200 : 201).json({ data: order });
}

// validate() has already replaced req.query with the parsed value.
export async function list(req: Request, res: Response): Promise<void> {
  res.json(
    await service.listOrders(
      parseObjectId(req.params.branchId),
      req.query as unknown as ListOrdersQuery,
    ),
  );
}

export async function get(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.getOrder(getCtx(req), parseObjectId(req.params.id)) });
}

export async function voidOrder(req: Request, res: Response): Promise<void> {
  res.json({
    data: await service.voidOrder(
      getCtx(req),
      parseObjectId(req.params.id),
      req.body as ReasonInput,
    ),
  });
}

export async function refund(req: Request, res: Response): Promise<void> {
  res.json({
    data: await service.refundOrder(
      getCtx(req),
      parseObjectId(req.params.id),
      req.body as ReasonInput,
    ),
  });
}
