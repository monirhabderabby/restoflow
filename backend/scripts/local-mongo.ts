/**
 * Dev helper: runs a persistent single-node MongoDB replica set on :27017 (no Docker/mongod install
 * needed; the mongod binary is fetched once by mongodb-memory-server).
 * Usage: npm run db:local   ->   DATABASE_URL=mongodb://127.0.0.1:27017/restoflow?replicaSet=rs0
 */
import { mkdirSync } from 'node:fs';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const dbPath = new URL('../.data/mongo', import.meta.url).pathname;
mkdirSync(dbPath, { recursive: true });

const rs = await MongoMemoryReplSet.create({
  replSet: { count: 1, name: 'rs0', storageEngine: 'wiredTiger', dbName: 'restoflow' },
  instanceOpts: [{ port: 27017, dbPath, storageEngine: 'wiredTiger' }],
});
console.log(`Replica set ready: ${rs.getUri('restoflow')}`);
console.log('Press Ctrl+C to stop.');

const stop = async (): Promise<void> => {
  await rs.stop({ doCleanup: false });
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
