import { env } from '../config/env.js';

/** True only for https URLs on the configured EdgeStore host (or its subdomains). */
export function isEdgeStoreUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = env.EDGESTORE_URL_HOST.toLowerCase();
    const h = url.hostname.toLowerCase();
    return url.protocol === 'https:' && (h === host || h.endsWith(`.${host}`));
  } catch {
    return false;
  }
}
