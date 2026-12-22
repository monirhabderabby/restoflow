import { api } from '@/lib/api-client';

export type DiningTable = {
  id: string;
  branchId: string;
  code: string;
  capacity: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreateTableBody = { code: string; capacity: number };
export type UpdateTableBody = Partial<CreateTableBody> & { isActive?: boolean };

export const listTables = (branchId: string) => api<DiningTable[]>(`/branches/${branchId}/tables`);
export const createTable = (branchId: string, body: CreateTableBody) =>
  api<DiningTable>(`/branches/${branchId}/tables`, { method: 'POST', body: JSON.stringify(body) });
export const updateTable = (id: string, body: UpdateTableBody) =>
  api<DiningTable>(`/tables/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
