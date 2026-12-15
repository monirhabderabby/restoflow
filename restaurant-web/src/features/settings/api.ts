import { api } from '@/lib/api-client';

export type TenantSettings = { cutoffHour: number };

export const getSettings = () => api<TenantSettings>('/tenant/settings');
export const updateSettings = (body: TenantSettings) =>
  api<TenantSettings>('/tenant/settings', { method: 'PATCH', body: JSON.stringify(body) });
