import type { Request, Response } from 'express';
import { getCtx } from '../../lib/context.js';
import { parseObjectId } from '../../lib/objectId.js';
import type {
  CreateStaffInput,
  ListStaffQuery,
  ResetPasswordInput,
  TransferStaffInput,
  UpdateStaffInput,
} from './staff.schemas.js';
import * as service from './staff.service.js';

const idOf = (req: Request): string => parseObjectId(req.params.id);

// validate() has already replaced req.query with the parsed, defaulted value.
export async function list(req: Request, res: Response): Promise<void> {
  res.json(await service.listStaff(getCtx(req), req.query as unknown as ListStaffQuery));
}
export async function create(req: Request, res: Response): Promise<void> {
  res
    .status(201)
    .json({ data: await service.createStaff(getCtx(req), req.body as CreateStaffInput) });
}
export async function get(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.getStaff(getCtx(req), idOf(req)) });
}
export async function update(req: Request, res: Response): Promise<void> {
  res.json({
    data: await service.updateStaff(getCtx(req), idOf(req), req.body as UpdateStaffInput),
  });
}
export async function transfer(req: Request, res: Response): Promise<void> {
  res.json({
    data: await service.transferStaff(getCtx(req), idOf(req), req.body as TransferStaffInput),
  });
}
export async function activate(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.setStaffActive(getCtx(req), idOf(req), true) });
}
export async function deactivate(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.setStaffActive(getCtx(req), idOf(req), false) });
}
export async function resetPassword(req: Request, res: Response): Promise<void> {
  res.json({
    data: await service.resetStaffPassword(getCtx(req), idOf(req), req.body as ResetPasswordInput),
  });
}
