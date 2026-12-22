import type { Request, Response } from 'express';
import { getCtx } from '../../lib/context.js';
import { parseObjectId } from '../../lib/objectId.js';
import type { CreateTableInput, UpdateTableInput } from './tables.schemas.js';
import * as service from './tables.service.js';

const branchIdOf = (req: Request): string => parseObjectId(req.params.branchId);

export async function list(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.listTables(branchIdOf(req)) });
}
export async function create(req: Request, res: Response): Promise<void> {
  res.status(201).json({
    data: await service.createTable(getCtx(req), branchIdOf(req), req.body as CreateTableInput),
  });
}
export async function update(req: Request, res: Response): Promise<void> {
  res.json({
    data: await service.updateTable(
      getCtx(req),
      parseObjectId(req.params.id),
      req.body as UpdateTableInput,
    ),
  });
}
