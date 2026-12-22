import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

let replSet: MongoMemoryReplSet | undefined;

/**
 * Tests run against a real single-node MongoDB replica set.
 * TEST_DATABASE_URL (a replica-set URL) is used when provided; otherwise an ephemeral
 * replica set is started via mongodb-memory-server.
 */
export async function setup(): Promise<void> {
  let url = process.env.TEST_DATABASE_URL;
  if (!url) {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, name: 'rs0' } });
    url = replSet.getUri('restoflow_test');
  }
  process.env.DATABASE_URL = url;
  // Create collections + unique indexes in the test database. Must not block the event loop:
  // mongod is a child of this process, and while execSync blocks, nobody drains its log pipe;
  // once that pipe fills, mongod stalls and db push hangs (first seen in T07).
  await promisify(execFile)(
    'npx',
    ['prisma', 'db', 'push', '--skip-generate', '--accept-data-loss'],
    {
      env: { ...process.env, DATABASE_URL: url },
      timeout: 120_000,
    },
  );
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
  process.env.CORS_ORIGINS = 'http://localhost:3000';
}

export async function teardown(): Promise<void> {
  await replSet?.stop();
}
