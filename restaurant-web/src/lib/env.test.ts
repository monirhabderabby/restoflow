import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const valid = {
  NEXT_PUBLIC_TENANT_ID: 'aaaaaaaaaaaaaaaaaaaaaaaa',
  NEXT_PUBLIC_APP_DOMAIN: 'pizza.example.com',
  NEXT_PUBLIC_API_URL: 'http://localhost:4000',
};

describe('parseEnv', () => {
  it('accepts a complete environment', () => {
    expect(parseEnv(valid).NEXT_PUBLIC_TENANT_ID).toBe(valid.NEXT_PUBLIC_TENANT_ID);
  });
  it('fails loudly when the tenant id is missing', () => {
    expect(() => parseEnv({ ...valid, NEXT_PUBLIC_TENANT_ID: undefined })).toThrow(/NEXT_PUBLIC_TENANT_ID/);
  });
  it('rejects a malformed tenant id and api url', () => {
    expect(() => parseEnv({ ...valid, NEXT_PUBLIC_TENANT_ID: 'nope' })).toThrow(/tenant id/);
    expect(() => parseEnv({ ...valid, NEXT_PUBLIC_API_URL: 'not a url' })).toThrow(/NEXT_PUBLIC_API_URL/);
  });
});
