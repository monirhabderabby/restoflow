import type { CookieOptions, Response } from 'express';
import { env } from '../../config/env.js';

export const COOKIE_NAME = 'rf_token';

const baseOptions = (): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: env.NODE_ENV === 'production',
  path: '/',
  ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
});

export const setAuthCookie = (res: Response, token: string, expiresAt: Date): void => {
  res.cookie(COOKIE_NAME, token, { ...baseOptions(), expires: expiresAt });
};

export const clearAuthCookie = (res: Response): void => {
  res.clearCookie(COOKIE_NAME, baseOptions());
};
