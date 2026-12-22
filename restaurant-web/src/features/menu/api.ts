import { api } from '@/lib/api-client';

export type MenuItem = {
  id: string;
  name: string;
  category: string;
  /** poisha */
  basePrice: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreateMenuItemBody = { name: string; category: string; basePrice: number };
export type UpdateMenuItemBody = Partial<CreateMenuItemBody> & { isActive?: boolean };

export const listMenuItems = () => api<MenuItem[]>('/menu-items');
export const listCategories = () => api<string[]>('/menu-items/categories');
export const createMenuItem = (body: CreateMenuItemBody) =>
  api<MenuItem>('/menu-items', { method: 'POST', body: JSON.stringify(body) });
export const updateMenuItem = (id: string, body: UpdateMenuItemBody) =>
  api<MenuItem>(`/menu-items/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
