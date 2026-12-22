import { api } from '@/lib/api-client';

export type BranchStatus = 'ACTIVE' | 'ARCHIVED';
export type BranchStatusFilter = BranchStatus | 'ALL';

export type Branch = {
  id: string;
  name: string;
  address: string;
  phone: string | null;
  receiptPrefix: string;
  status: BranchStatus;
  archivedAt: string | null;
  createdAt: string;
  /** Active staff currently assigned here. */
  staffCount: number;
};

export type CreateBranchBody = { name: string; address: string; phone?: string; receiptPrefix: string };
export type UpdateBranchBody = { name?: string; address?: string; phone?: string | null };

export const getBranch = (id: string) => api<Branch>(`/branches/${id}`);
export const listBranches = (status: BranchStatusFilter) => api<Branch[]>(`/branches?status=${status}`);
export const createBranch = (body: CreateBranchBody) =>
  api<Branch>('/branches', { method: 'POST', body: JSON.stringify(body) });
export const updateBranch = (id: string, body: UpdateBranchBody) =>
  api<Branch>(`/branches/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
export const archiveBranch = (id: string) => api<Branch>(`/branches/${id}/archive`, { method: 'POST' });
export const unarchiveBranch = (id: string) => api<Branch>(`/branches/${id}/unarchive`, { method: 'POST' });
