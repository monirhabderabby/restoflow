import { notFound } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import type { UpdateSettingsInput } from './tenant-settings.schemas.js';

export type TenantSettingsDto = { cutoffHour: number };

export async function getSettings(tenantId: string): Promise<TenantSettingsDto> {
  const t = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { cutoffHour: true },
  });
  if (!t) throw notFound('Tenant not found');
  return { cutoffHour: t.cutoffHour };
}

export async function updateSettings(
  tenantId: string,
  input: UpdateSettingsInput,
): Promise<TenantSettingsDto> {
  const t = await prisma.tenant.update({
    where: { id: tenantId },
    data: { cutoffHour: input.cutoffHour },
    select: { cutoffHour: true },
  });
  return { cutoffHour: t.cutoffHour };
}
