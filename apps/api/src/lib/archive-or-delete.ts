import mongoose, { type Document, type Model } from 'mongoose';
import { writeAuditLog } from './write-audit-log.js';

export interface ArchiveOrDeleteOptions {
  dependentCount?: number;
  everPublished?: boolean;
  reason?: string;
  userId: string;
  resource: string;
  details?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
}

export interface ArchiveOrDeleteResult {
  archived: boolean;
  deleted: boolean;
}

/**
 * The single delete-route policy for records that may carry history.
 *
 * DELETE is the transport verb, not the record lifecycle. Every record is
 * archived and stays readable by id; this helper never hard-deletes.
 */
export async function archiveOrDelete<T extends Document>(
  record: T,
  options: ArchiveOrDeleteOptions,
): Promise<ArchiveOrDeleteResult> {
  const dependentCount = options.dependentCount ?? 0;
  const everPublished = options.everPublished ?? false;
  const model = record.constructor as Model<T>;
  const id = record._id as mongoose.Types.ObjectId;
  const reason = options.reason?.trim().slice(0, 500) || 'Archived by admin';

  await model.collection.updateOne(
    { _id: id },
    {
      $set: {
        archivedAt: new Date(),
        archivedBy: new mongoose.Types.ObjectId(options.userId),
        archiveReason: reason,
      },
    },
  );
  await writeAuditLog({
    userId: options.userId,
    action: 'archive',
    resource: options.resource,
    resourceId: String(id),
    details: { ...options.details, reason, dependentCount, everPublished },
    ip: options.ip,
    userAgent: options.userAgent,
  });
  return { archived: true, deleted: false };
}
