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
 * The single delete policy for records that may carry history.
 *
 * A record with dependents or one that was ever visible is archived and stays
 * readable by id. Only a record that never reached anyone is removed.
 */
export async function archiveOrDelete<T extends Document>(
  record: T,
  options: ArchiveOrDeleteOptions,
): Promise<ArchiveOrDeleteResult> {
  const dependentCount = options.dependentCount ?? 0;
  const everPublished = options.everPublished ?? false;
  const archive = dependentCount > 0 || everPublished;
  const model = record.constructor as Model<T>;
  const id = record._id as mongoose.Types.ObjectId;
  const reason = options.reason?.trim().slice(0, 500) || 'Archived by admin';

  if (archive) {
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

  await model.collection.deleteOne({ _id: id });
  await writeAuditLog({
    userId: options.userId,
    action: 'delete',
    resource: options.resource,
    resourceId: String(id),
    details: options.details ?? {},
    ip: options.ip,
    userAgent: options.userAgent,
  });
  return { archived: false, deleted: true };
}
