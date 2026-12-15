import '@testing-library/jest-dom/vitest';

process.env.NEXT_PUBLIC_TENANT_ID ??= '0123456789abcdef01234567';
process.env.NEXT_PUBLIC_APP_DOMAIN ??= 'test.restoflow.local';
process.env.NEXT_PUBLIC_API_URL ??= 'http://localhost:4000';
