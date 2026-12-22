import { api, apiPage } from '@/lib/api-client';
import type { BranchStatus } from '@/features/branches/api';

export type StaffType = 'COUNTER' | 'GENERAL';
export type StaffStatusFilter = 'ACTIVE' | 'INACTIVE' | 'ALL';

export type Staff = {
  id: string;
  type: StaffType;
  name: string;
  phone: string | null;
  homeAddress: string | null;
  designation: string | null;
  notes: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  branch: { id: string; name: string; status: BranchStatus };
  email: string | null;
  canLogIn: boolean;
  createdAt: string;
  updatedAt: string;
};

export type StaffTransfer = {
  id: string;
  from: { id: string; name: string };
  to: { id: string; name: string };
  at: string;
};
export type StaffDetail = Staff & { transfers: StaffTransfer[] };

export type StaffFilters = {
  branchId?: string;
  type?: StaffType;
  status: StaffStatusFilter;
  page: number;
  pageSize: number;
};

type ProfileBody = {
  name: string;
  phone?: string | null;
  homeAddress?: string | null;
  designation?: string | null;
  notes?: string | null;
  avatarUrl?: string | null;
};
export type CreateStaffBody = ProfileBody & {
  branchId: string;
  type: StaffType;
  credentials?: { email: string; password: string };
};
export type UpdateStaffBody = Partial<ProfileBody>;

export function staffQueryString(f: StaffFilters): string {
  const q = new URLSearchParams({ status: f.status, page: String(f.page), pageSize: String(f.pageSize) });
  if (f.branchId) q.set('branchId', f.branchId);
  if (f.type) q.set('type', f.type);
  return q.toString();
}

export const listStaff = (f: StaffFilters) => apiPage<Staff[]>(`/staff?${staffQueryString(f)}`);
export const getStaff = (id: string) => api<StaffDetail>(`/staff/${id}`);
export const createStaff = (body: CreateStaffBody) =>
  api<Staff>('/staff', { method: 'POST', body: JSON.stringify(body) });
export const updateStaff = (id: string, body: UpdateStaffBody) =>
  api<Staff>(`/staff/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
export const transferStaff = (id: string, toBranchId: string) =>
  api<StaffDetail>(`/staff/${id}/transfer`, { method: 'POST', body: JSON.stringify({ toBranchId }) });
export const setStaffActive = (id: string, active: boolean) =>
  api<Staff>(`/staff/${id}/${active ? 'activate' : 'deactivate'}`, { method: 'POST' });
export const resetStaffPassword = (id: string, password: string) =>
  api<{ ok: true }>(`/staff/${id}/reset-password`, { method: 'POST', body: JSON.stringify({ password }) });
