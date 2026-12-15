import type { Request, Response } from 'express';
import { parseObjectId } from '../../lib/objectId.js';
import type { CreateAdminInput, CreateTenantInput } from './tenants.schemas.js';
import * as service from './tenants.service.js';

const idOf = (req: Request): string => parseObjectId(req.params.id);

export async function list(_req: Request, res: Response): Promise<void> {
  res.json({ data: await service.listTenants() });
}
export async function create(req: Request, res: Response): Promise<void> {
  res.status(201).json({ data: await service.createTenant(req.body as CreateTenantInput) });
}
export async function get(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.getTenant(idOf(req)) });
}
export async function setActive(req: Request, res: Response): Promise<void> {
  const { isActive } = req.body as { isActive: boolean };
  res.json({ data: await service.setTenantActive(idOf(req), isActive) });
}
export async function createAdmin(req: Request, res: Response): Promise<void> {
  res
    .status(201)
    .json({ data: await service.createInitialAdmin(idOf(req), req.body as CreateAdminInput) });
}
export async function branding(req: Request, res: Response): Promise<void> {
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ data: await service.getBranding(idOf(req)) });
}
