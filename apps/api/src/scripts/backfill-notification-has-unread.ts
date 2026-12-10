/**
 * Idempotent migration script to backfill `hasUnread` on existing Notification documents.
 *
 * Sets:
 *   - `hasUnread: true` for every document with non-empty `unreadBy` (`unreadBy.0` exists)
 *   - `hasUnread: false` for every document with empty or missing `unreadBy`
 *
 * Safe to run repeatedly; documents that already match are not modified.
 *
 * Usage:
 *   bun run src/scripts/backfill-notification-has-unread.ts
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDatabase, disconnectDatabase } from '../lib/db.js';
import { logger } from '../lib/logger.js';
import { Notification } from '../models/notification.js';

export interface BackfillNotificationHasUnreadResult {
  markedUnreadMatched: number;
  markedUnreadModified: number;
  markedReadMatched: number;
  markedReadModified: number;
}

export async function backfillNotificationHasUnread(): Promise<BackfillNotificationHasUnreadResult> {
  const setTrueResult = await Notification.updateMany(
    { 'unreadBy.0': { $exists: true }, hasUnread: { $ne: true } } as Record<string, unknown>,
    { $set: { hasUnread: true } },
  );

  const setFalseResult = await Notification.updateMany(
    { 'unreadBy.0': { $exists: false }, hasUnread: { $ne: false } } as Record<string, unknown>,
    { $set: { hasUnread: false } },
  );

  return {
    markedUnreadMatched: setTrueResult.matchedCount,
    markedUnreadModified: setTrueResult.modifiedCount,
    markedReadMatched: setFalseResult.matchedCount,
    markedReadModified: setFalseResult.modifiedCount,
  };
}

async function main(): Promise<void> {
  await connectDatabase();
  try {
    const result = await backfillNotificationHasUnread();
    logger.info(result, 'Backfilled Notification.hasUnread successfully');
  } finally {
    await disconnectDatabase();
  }
}

const isDirectRun =
  typeof process !== 'undefined' &&
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main().catch((err: unknown) => {
    logger.error({ err }, 'Failed to backfill Notification.hasUnread');
    process.exit(1);
  });
}
