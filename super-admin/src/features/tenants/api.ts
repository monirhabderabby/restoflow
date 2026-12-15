import { api } from "@/lib/api-client";

export type Tenant = {
  id: string;
  name: string;
  subdomain: string;
  logoUrl: string;
  hqAddress: string;
  slogan: string | null;
  cutoffHour: number;
  isActive: boolean;
  createdAt: string;
  adminCount: number;
  admin: { id: string; email: string } | null;
};
export type CreateTenantBody = {
  name: string;
  hqAddress: string;
  subdomain: string;
  logoUrl: string;
  slogan?: string;
};

export const listTenants = () => api<Tenant[]>("/tenants");
export const getTenant = (id: string) => api<Tenant>(`/tenants/${id}`);
export const createTenant = (body: CreateTenantBody) =>
  api<Tenant>("/tenants", { method: "POST", body: JSON.stringify(body) });
export const createAdmin = (
  id: string,
  body: { email: string; password: string },
) =>
  api<{ id: string; email: string }>(`/tenants/${id}/admin`, {
    method: "POST",
    body: JSON.stringify(body),
  });
export const setTenantActive = (id: string, isActive: boolean) =>
  api<Tenant>(`/tenants/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
