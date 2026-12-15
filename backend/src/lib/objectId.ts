import { notFound } from './errors.js';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Malformed ids can never exist -> 404 instead of a Prisma error. */
export function parseObjectId(value: unknown): string {
  if (typeof value !== 'string' || !OBJECT_ID.test(value)) throw notFound();
  return value;
}

export const isUniqueViolation = (e: unknown): boolean =>
  typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002';
