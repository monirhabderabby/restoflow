import { api } from "@/lib/api-client";

export type SessionUser = {
  id: string;
  role: "SUPER_ADMIN" | "ADMIN" | "COUNTER";
  email: string;
  tenantId: string | null;
  branchId: string | null;
  name: string | null;
};

export const login = (email: string, password: string) =>
  api<{ user: SessionUser }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
export const logout = () =>
  api<{ ok: true }>("/auth/logout", { method: "POST" });
export const me = () => api<{ user: SessionUser }>("/auth/me");
