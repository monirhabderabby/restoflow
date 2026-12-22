import type { MenuItem } from '@prisma/client';
import type { RequestContext } from '../../lib/context.js';
import { requireTenantId } from '../../lib/context.js';
import { AppError, notFound } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import type { CreateMenuItemInput, ListMenuQuery, UpdateMenuItemInput } from './menu.schemas.js';

export type MenuItemDto = {
  id: string;
  name: string;
  category: string;
  /** poisha */
  basePrice: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const toDto = (m: MenuItem): MenuItemDto => ({
  id: m.id,
  name: m.name,
  category: m.category,
  basePrice: m.basePrice,
  isActive: m.isActive,
  createdAt: m.createdAt,
  updatedAt: m.updatedAt,
});

/** Counter staff only ever see what the POS may sell (R-MN-2); ADMIN sees everything. */
const onlyActive = (ctx: RequestContext): boolean => ctx.role === 'COUNTER';

export async function listMenuItems(
  ctx: RequestContext,
  query: ListMenuQuery,
): Promise<MenuItemDto[]> {
  const tenantId = requireTenantId(ctx);
  const isActive = onlyActive(ctx)
    ? true
    : query.active === undefined
      ? undefined
      : query.active === 'true';
  const rows = await prisma.menuItem.findMany({
    where: {
      tenantId,
      isActive,
      category: query.category ? { equals: query.category, mode: 'insensitive' } : undefined,
    },
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  });
  return rows.map(toDto);
}

export async function listCategories(ctx: RequestContext): Promise<string[]> {
  const tenantId = requireTenantId(ctx);
  const rows = await prisma.menuItem.findMany({
    where: { tenantId, isActive: onlyActive(ctx) ? true : undefined },
    distinct: ['category'],
    select: { category: true },
  });
  return rows.map((r) => r.category).sort((a, b) => a.localeCompare(b));
}

/** "rice" joins an existing "Rice" category instead of starting a near-duplicate one. */
async function canonicalCategory(tenantId: string, category: string): Promise<string> {
  const existing = await prisma.menuItem.findFirst({
    where: { tenantId, category: { equals: category, mode: 'insensitive' } },
    select: { category: true },
  });
  return existing?.category ?? category;
}

const DUPLICATE = 'An item with this name already exists in this category';

/** Soft uniqueness (no index): same name in the same category, ignoring case, is a 409. */
async function assertNameFree(
  tenantId: string,
  name: string,
  category: string,
  exceptId?: string,
): Promise<void> {
  const clash = await prisma.menuItem.findFirst({
    where: {
      tenantId,
      name: { equals: name, mode: 'insensitive' },
      category: { equals: category, mode: 'insensitive' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (clash) throw new AppError(409, 'CONFLICT', DUPLICATE, [{ path: 'name', message: DUPLICATE }]);
}

async function loadItem(tenantId: string, id: string): Promise<MenuItem> {
  const item = await prisma.menuItem.findFirst({ where: { id, tenantId } });
  if (!item) throw notFound('Menu item not found');
  return item;
}

export async function createMenuItem(
  ctx: RequestContext,
  input: CreateMenuItemInput,
): Promise<MenuItemDto> {
  const tenantId = requireTenantId(ctx);
  const category = await canonicalCategory(tenantId, input.category);
  await assertNameFree(tenantId, input.name, category);
  return toDto(await prisma.menuItem.create({ data: { ...input, category, tenantId } }));
}

/** Price edits only change the menu; past orders keep their own snapshot (T07). */
export async function updateMenuItem(
  ctx: RequestContext,
  id: string,
  input: UpdateMenuItemInput,
): Promise<MenuItemDto> {
  const tenantId = requireTenantId(ctx);
  const item = await loadItem(tenantId, id);
  const category =
    input.category !== undefined
      ? await canonicalCategory(tenantId, input.category)
      : item.category;
  if (input.name !== undefined || input.category !== undefined) {
    await assertNameFree(tenantId, input.name ?? item.name, category, id);
  }
  const updated = await prisma.menuItem.update({
    where: { id },
    data: { ...input, ...(input.category !== undefined ? { category } : {}) },
  });
  return toDto(updated);
}
