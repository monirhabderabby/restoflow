import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { loginErrorMessage } from './login-errors';

describe('loginErrorMessage', () => {
  it('maps 401 to the generic credentials message', () => {
    expect(loginErrorMessage(new ApiError(401, 'INVALID_CREDENTIALS', 'x'))).toBe('Invalid email or password.');
  });
  it('maps 429 to a rate-limit message', () => {
    expect(loginErrorMessage(new ApiError(429, 'RATE_LIMITED', 'x'))).toMatch(/too many/i);
  });
  it('falls back for anything else, including network failures', () => {
    expect(loginErrorMessage(new ApiError(500, 'INTERNAL', 'x'))).toMatch(/something went wrong/i);
    expect(loginErrorMessage(new TypeError('Failed to fetch'))).toMatch(/something went wrong/i);
  });
});
