import { randomUUID } from 'node:crypto';
import { JobLease } from '../models/jobLease.js';
import { logger } from './logger.js';

export const DEFAULT_LEASE_OWNER_ID = `api-${process.pid}-${randomUUID().slice(0, 8)}`;

export interface AcquireJobLeaseOptions {
  jobName: string;
  windowKey: string;
  leaseDurationMs: number;
  ownerId?: string;
  now?: Date;
}

export interface JobLeaseHandle {
  leaseKey: string;
  ownerId: string;
}

function isDuplicateKeyError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  return code === 11000;
}

/**
 * Atomically acquires a MongoDB distributed lease for (jobName, windowKey).
 *
 * - First attempts a unique `_id` insert so concurrent replicas race atomically.
 * - If a lease document already exists, allows atomic takeover ONLY when the
 *   previous holder is still in `status: 'running'` and its `expiresAt` has
 *   elapsed (crashed worker recovery).
 * - Completed/failed leases for the same windowKey block duplicate runs across
 *   replicas with minor clock skew until MongoDB TTL cleans them up.
 */
export async function acquireJobLease(
  options: AcquireJobLeaseOptions,
): Promise<JobLeaseHandle | null> {
  const { jobName, windowKey, leaseDurationMs } = options;
  const ownerId = options.ownerId ?? DEFAULT_LEASE_OWNER_ID;
  const now = options.now ?? new Date();
  const expiresAt = new Date(now.getTime() + leaseDurationMs);
  const leaseKey = `${jobName}:${windowKey}`;

  try {
    await JobLease.create({
      _id: leaseKey,
      jobName,
      windowKey,
      ownerId,
      status: 'running',
      acquiredAt: now,
      expiresAt,
    });
    return { leaseKey, ownerId };
  } catch (err) {
    if (!isDuplicateKeyError(err)) {
      throw err;
    }
  }

  // Document already exists — take over only if a previous worker crashed and its lease expired.
  const stolen = await JobLease.findOneAndUpdate(
    {
      _id: leaseKey,
      status: 'running',
      expiresAt: { $lte: now },
    },
    {
      $set: {
        ownerId,
        acquiredAt: now,
        expiresAt,
      },
    },
    { returnDocument: 'after' },
  ).lean();

  if (!stolen) {
    return null;
  }

  logger.warn({ jobName, windowKey, ownerId }, 'Took over expired cron job lease');
  return { leaseKey, ownerId };
}

export async function markJobLeaseFinished(
  handle: JobLeaseHandle,
  status: 'completed' | 'failed',
  retentionMs?: number,
): Promise<void> {
  const now = new Date();
  const update: Record<string, unknown> = {
    status,
    completedAt: now,
  };
  if (retentionMs !== undefined) {
    update.expiresAt = new Date(now.getTime() + retentionMs);
  }
  await JobLease.updateOne({ _id: handle.leaseKey, ownerId: handle.ownerId }, { $set: update });
}

export interface WithJobLeaseOptions extends AcquireJobLeaseOptions {
  /** Minimum time to retain a completed/failed lease before TTL cleanup. */
  completedRetentionMs?: number;
}

/**
 * Executes `fn` only if this replica wins the distributed lease for the window.
 * Returns `{ executed: true, result }` on execution or `{ executed: false }` if skipped.
 */
export async function withJobLease<T>(
  options: WithJobLeaseOptions,
  fn: () => Promise<T>,
): Promise<{ executed: true; result: T } | { executed: false }> {
  const handle = await acquireJobLease(options);
  if (!handle) {
    logger.debug(
      { jobName: options.jobName, windowKey: options.windowKey },
      'Skipping cron job — lease already held for this window',
    );
    return { executed: false };
  }

  const retentionMs = options.completedRetentionMs ?? Math.max(options.leaseDurationMs, 120_000);

  try {
    const result = await fn();
    await markJobLeaseFinished(handle, 'completed', retentionMs).catch((err) => {
      logger.warn({ err, leaseKey: handle.leaseKey }, 'Failed to mark job lease completed');
    });
    return { executed: true, result };
  } catch (err) {
    await markJobLeaseFinished(handle, 'failed', retentionMs).catch((leaseErr) => {
      logger.warn({ err: leaseErr, leaseKey: handle.leaseKey }, 'Failed to mark job lease failed');
    });
    throw err;
  }
}
