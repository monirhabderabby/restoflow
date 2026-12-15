import type { Request, Response } from 'express';
import { getCtx, requireTenantId } from '../../lib/context.js';
import type { UpdateSettingsInput } from './tenant-settings.schemas.js';
import * as service from './tenant-settings.service.js';

export async function get(req: Request, res: Response): Promise<void> {
  res.json({ data: await service.getSettings(requireTenantId(getCtx(req))) });
}
export async function update(req: Request, res: Response): Promise<void> {
  const tenantId = requireTenantId(getCtx(req));
  res.json({ data: await service.updateSettings(tenantId, req.body as UpdateSettingsInput) });
}
