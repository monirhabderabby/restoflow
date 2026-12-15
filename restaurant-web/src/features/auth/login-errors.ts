import { ApiError } from '@/lib/api-client';

/** Generic on purpose: never reveals whether the email exists or belongs to another restaurant. */
export function loginErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) return 'Too many attempts. Try again later.';
    if (error.status === 401) return 'Invalid email or password.';
  }
  return 'Something went wrong. Please try again.';
}
