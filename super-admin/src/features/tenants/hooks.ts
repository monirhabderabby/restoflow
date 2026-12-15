"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "./api";

export const useTenants = () =>
  useQuery({ queryKey: ["tenants"], queryFn: api.listTenants });
export const useTenant = (id: string) =>
  useQuery({ queryKey: ["tenants", id], queryFn: () => api.getTenant(id) });

export function useCreateTenant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.createTenant,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tenants"] }),
  });
}
export function useCreateAdmin(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; password: string }) =>
      api.createAdmin(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tenants"] }),
  });
}
export function useSetActive(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (isActive: boolean) => api.setTenantActive(id, isActive),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tenants"] }),
  });
}
