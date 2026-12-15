import type { Request, Response } from 'express';
import { getCtx } from '../../lib/context.js';
import { parseObjectId } from '../../lib/objectId.js';
import type {
  CreateBranchInput,
  ListBranchesQuery,
  UpdateBranchInput,
} from './branches.schemas.js';
import * as service from './branches.service.js';

const idOf = (req: Request): string => parseObjectId(req.params.id);

export async function list(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.listBranches(getCtx(req), req.query as ListBranchesQuery) });
}
export async function create(req: Request, res: Response): Promise<void> {
  res
    .status(201)
    .json({ data: await service.createBranch(getCtx(req), req.body as CreateBranchInput) });
}
export async function get(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.getBranch(getCtx(req), idOf(req)) });
}
export async function update(req: Request, res: Response): Promise<void> {
  res.json({
    data: await service.updateBranch(getCtx(req), idOf(req), req.body as UpdateBranchInput),
  });
}
export async function archive(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.setBranchArchived(getCtx(req), idOf(req), true) });
}
export async function unarchive(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.setBranchArchived(getCtx(req), idOf(req), false) });
}
