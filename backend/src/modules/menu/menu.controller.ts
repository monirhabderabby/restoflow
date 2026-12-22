import type { Request, Response } from 'express';
import { getCtx } from '../../lib/context.js';
import { parseObjectId } from '../../lib/objectId.js';
import type { CreateMenuItemInput, ListMenuQuery, UpdateMenuItemInput } from './menu.schemas.js';
import * as service from './menu.service.js';

// validate() has already replaced req.query with the parsed value.
export async function list(req: Request, res: Response): Promise<void> {
  res.json({
    data: await service.listMenuItems(getCtx(req), req.query as unknown as ListMenuQuery),
  });
}
export async function categories(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.listCategories(getCtx(req)) });
}
export async function create(req: Request, res: Response): Promise<void> {
  res
    .status(201)
    .json({ data: await service.createMenuItem(getCtx(req), req.body as CreateMenuItemInput) });
}
export async function update(req: Request, res: Response): Promise<void> {
  res.json({
    data: await service.updateMenuItem(
      getCtx(req),
      parseObjectId(req.params.id),
      req.body as UpdateMenuItemInput,
    ),
  });
}
