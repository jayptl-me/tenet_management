import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const API_ROOT = fileURLToPath(new URL('../../', import.meta.url));

describe('Demo data command', () => {
  it('seeds bills and payments to the end', async () => {
    const mongo = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    try {
      const uri = mongo.getUri('demo-seed');
      // Async spawn: a blocking one would stall the in-memory server's pipes.
      const code = await new Promise((resolve) => {
        spawn('bun', ['src/scripts/seed-dashboard-telemetry.ts'], {
          cwd: API_ROOT,
          env: {
            ...process.env,
            NODE_ENV: 'development',
            MONGODB_URI: uri,
            ADMIN_PASSWORD: 'Demo-seed-test-only-9a7f',
          },
          stdio: 'ignore',
        }).on('exit', resolve);
      });
      expect(code).toBe(0);

      const client = await mongoose.createConnection(uri).asPromise();
      const waiting = await client
        .collection('payments')
        .countDocuments({ status: 'pending_verification' });
      await client.close();
      expect(waiting).toBe(2);
    } finally {
      await mongo.stop();
    }
  }, 180_000);
});
