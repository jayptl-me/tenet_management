/* eslint-disable @typescript-eslint/no-explicit-any */
import mongoose from 'mongoose';
import { Notification, type INotificationDocument } from '../models/notification.js';
import { User, type IUserDocument } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Room } from '../models/room.js';
import { Guardian } from '../models/guardian.js';
import { publishToNtfy, buildClickUrl } from '../lib/ntfy.js';
import { broadcast, broadcastBatch } from '../lib/eventBus.js';
import { broadcastBadgesUpdate } from '../lib/broadcast-badges.js';
import { logger } from '../lib/logger.js';
import type { INotificationType, SSEMessage, INotificationCreate } from '@pg/types';

// Mongoose v9 strict types require casting for filter objects. The room model
// itself uses `any` typed schemas, so we follow the same pattern.
const NotifModel = Notification as any;
const UserModel = User as any;
const TenantModel = Tenant as any;
const RoomModel = Room as any;
const GuardianModel = Guardian as any;

export interface CreateNotificationOptions extends INotificationCreate {
  senderId?: string;
  /**
   * Opt-in for individual targets only: allow delivery to accounts that were
   * just deactivated (for example, checkout confirmation notifications).
   */
  includeInactive?: boolean;
}

const NOTIFICATION_BATCH_CHUNK = 500;

export type ListNotificationOptions = {
  type?: INotificationType;
  /** When true, only items still in unreadBy for the requesting user. */
  unreadOnly?: boolean;
  /**
   * Non-admin: default is full history for recipients (F1).
   * `status=unread` is equivalent to unreadOnly=true.
   * `status=all` forces history even if unreadOnly was set.
   */
  status?: 'all' | 'unread';
};

function dedupeUsers(users: IUserDocument[]): IUserDocument[] {
  const seen = new Map<string, IUserDocument>();
  for (const user of users) {
    const key = String(user._id);
    if (!seen.has(key)) {
      seen.set(key, user);
    }
  }
  return Array.from(seen.values());
}

/**
 * Resolve target user IDs based on targetType, targetIds, and notification type.
 * F3: targetType `all` is residents only (active users with role tenant),
 * except `emergency` broadcasts which also include active linked guardians.
 */
export async function resolveTargetUsers(
  targetType: string,
  targetIds: string[],
  type?: INotificationType,
  options?: { includeInactive?: boolean },
): Promise<IUserDocument[]> {
  switch (targetType) {
    case 'all': {
      // Product intent: broadcast announcements to residents, not admins/guardians.
      // Emergency broadcasts also alert active guardians linked to active residents.
      const tenantUsers: IUserDocument[] = await UserModel.find({
        isActive: true,
        role: 'tenant',
      })
        .select('_id +ntfyTopic')
        .exec();

      if (type !== 'emergency') {
        return dedupeUsers(tenantUsers);
      }

      const activeTenants = await TenantModel.find({ isActive: true }).select('_id').exec();
      const activeTenantIds = activeTenants.map((t: any) => t._id);
      if (activeTenantIds.length === 0) {
        return dedupeUsers(tenantUsers);
      }

      const guardians = await GuardianModel.find({
        tenantId: { $in: activeTenantIds },
        isActive: true,
      })
        .select('userId')
        .exec();
      const guardianUserIds = guardians.map((g: any) => g.userId).filter(Boolean);
      if (guardianUserIds.length === 0) {
        return dedupeUsers(tenantUsers);
      }

      const guardianUsers: IUserDocument[] = await UserModel.find({
        _id: { $in: guardianUserIds },
        isActive: true,
      })
        .select('_id +ntfyTopic')
        .exec();
      return dedupeUsers([...tenantUsers, ...guardianUsers]);
    }
    case 'individual': {
      const filter: Record<string, unknown> = { _id: { $in: targetIds } };
      if (!options?.includeInactive) {
        filter.isActive = true;
      }
      const users: IUserDocument[] = await UserModel.find(filter).select('_id +ntfyTopic').exec();
      return dedupeUsers(users);
    }
    case 'floor': {
      const rooms = await RoomModel.find({ floorId: { $in: targetIds } })
        .select('_id')
        .exec();
      const roomIds = rooms.map((r: any) => r._id);
      const tenants = await TenantModel.find({ roomId: { $in: roomIds }, isActive: true })
        .select('_id userId')
        .exec();
      const userIds: unknown[] = tenants.map((t: any) => t.userId).filter(Boolean);
      if (type === 'emergency' && tenants.length > 0) {
        const tenantIds = tenants.map((t: any) => t._id);
        const guardians = await GuardianModel.find({
          tenantId: { $in: tenantIds },
          isActive: true,
        })
          .select('userId')
          .exec();
        userIds.push(...guardians.map((g: any) => g.userId).filter(Boolean));
      }
      const users: IUserDocument[] = await UserModel.find({
        _id: { $in: userIds },
        isActive: true,
      })
        .select('_id +ntfyTopic')
        .exec();
      return dedupeUsers(users);
    }
    case 'room': {
      const tenants = await TenantModel.find({ roomId: { $in: targetIds }, isActive: true })
        .select('_id userId')
        .exec();
      const userIds: unknown[] = tenants.map((t: any) => t.userId).filter(Boolean);
      if (type === 'emergency' && tenants.length > 0) {
        const tenantIds = tenants.map((t: any) => t._id);
        const guardians = await GuardianModel.find({
          tenantId: { $in: tenantIds },
          isActive: true,
        })
          .select('userId')
          .exec();
        userIds.push(...guardians.map((g: any) => g.userId).filter(Boolean));
      }
      const users: IUserDocument[] = await UserModel.find({
        _id: { $in: userIds },
        isActive: true,
      })
        .select('_id +ntfyTopic')
        .exec();
      return dedupeUsers(users);
    }
    default:
      return [];
  }
}

/**
 * Create a notification, persist it, push to ntfy, and broadcast via SSE.
 */
export async function createNotification(
  options: CreateNotificationOptions,
): Promise<INotificationDocument> {
  const {
    targetType,
    targetIds = [],
    title,
    body,
    type,
    data = {},
    sendPush = true,
    includeInactive = false,
  } = options;

  const targetUsers = await resolveTargetUsers(targetType, targetIds, type, { includeInactive });
  const recipientIds = targetUsers.map((u) => u._id);

  const doc = await NotifModel.create({
    targetType,
    targetIds,
    title,
    body,
    type,
    data: new Map(Object.entries(data)),
    // F1: permanent recipient set for history after mark-read
    recipientUserIds: recipientIds,
    unreadBy: recipientIds,
    sentAt: new Date(),
  });

  logger.info(
    { notificationId: doc._id, targetType, targetCount: recipientIds.length },
    'Notification created',
  );

  if (sendPush) {
    const clickUrl = buildClickUrl('/notifications');
    for (const user of targetUsers) {
      const topic = user.ntfyTopic;
      if (topic) {
        // A push is a side effect of the write, never part of it: it is not awaited
        // (a request never waits on ntfy.sh) and the transport gives up inside its
        // own bound. The SSE broadcast below is what the app actually shows.
        void publishToNtfy({
          topic,
          title,
          message: body,
          priority: type === 'emergency' ? 5 : 3,
          click: clickUrl,
          tags:
            type === 'emergency'
              ? 'rotating_light'
              : type === 'payment_verified'
                ? 'white_check_mark'
                : 'bell',
        }).catch((err) => {
          logger.error({ err, userId: String(user._id) }, 'ntfy push failed');
        });
      }
    }
  }

  const sseMessage: SSEMessage = {
    event: 'notification_created',
    data: {
      id: String(doc._id),
      targetType,
      targetIds,
      title,
      body,
      type,
      data,
      recipientUserIds: recipientIds.map(String),
      unreadBy: recipientIds.map(String),
      sentAt: doc.sentAt.toISOString(),
      createdAt: doc.createdAt.toISOString(),
    },
    timestamp: new Date().toISOString(),
  };

  broadcast(sseMessage);
  // D2: refresh admin sidebar badges after notification mutations
  void broadcastBadgesUpdate();
  return doc;
}

/**
 * Batch-create notifications in bulk: resolves all unique individual recipient
 * users in one chunked query, inserts notification rows with insertMany,
 * dispatches ntfy pushes and SSE events per item, and refreshes admin sidebar
 * badges once at the end.
 */
export async function createNotificationsBatch(
  items: CreateNotificationOptions[],
): Promise<INotificationDocument[]> {
  if (items.length === 0) return [];

  // Resolve all unique individual recipient users in chunked queries.
  const individualUserIdSet = new Set<string>();
  for (const item of items) {
    if (item.targetType === 'individual') {
      for (const rawId of item.targetIds ?? []) {
        const trimmed = String(rawId ?? '').trim();
        if (trimmed && mongoose.isValidObjectId(trimmed)) {
          individualUserIdSet.add(trimmed);
        }
      }
    }
  }

  const userById = new Map<string, IUserDocument>();
  const uniqueUserIds = Array.from(individualUserIdSet);
  for (let i = 0; i < uniqueUserIds.length; i += NOTIFICATION_BATCH_CHUNK) {
    const chunk = uniqueUserIds.slice(i, i + NOTIFICATION_BATCH_CHUNK);
    const users: IUserDocument[] = await UserModel.find({
      _id: { $in: chunk },
      isActive: true,
    })
      .select('_id +ntfyTopic')
      .exec();
    for (const user of users) {
      userById.set(String(user._id), user);
    }
  }

  const now = new Date();
  const resolvedEntries: Array<{
    options: CreateNotificationOptions;
    targetUsers: IUserDocument[];
    recipientIds: unknown[];
    docPayload: Record<string, unknown>;
  }> = [];

  for (const options of items) {
    const { targetType, targetIds = [], title, body, type, data = {} } = options;
    let targetUsers: IUserDocument[];

    if (targetType === 'individual') {
      const seen = new Set<string>();
      targetUsers = [];
      for (const rawId of targetIds) {
        const key = String(rawId ?? '').trim();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const user = userById.get(key);
        if (user) targetUsers.push(user);
      }
    } else {
      targetUsers = await resolveTargetUsers(targetType, targetIds);
    }

    const recipientIds = targetUsers.map((u) => u._id);
    resolvedEntries.push({
      options,
      targetUsers,
      recipientIds,
      docPayload: {
        targetType,
        targetIds,
        title,
        body,
        type,
        data: new Map(Object.entries(data)),
        recipientUserIds: recipientIds,
        unreadBy: recipientIds,
        sentAt: now,
      },
    });
  }

  const insertedDocs: INotificationDocument[] = [];
  for (let i = 0; i < resolvedEntries.length; i += NOTIFICATION_BATCH_CHUNK) {
    const chunkPayloads = resolvedEntries
      .slice(i, i + NOTIFICATION_BATCH_CHUNK)
      .map((entry) => entry.docPayload);
    const docs: INotificationDocument[] = await NotifModel.insertMany(chunkPayloads);
    insertedDocs.push(...docs);
  }

  logger.info(
    { count: insertedDocs.length, uniqueRecipients: userById.size },
    'Notifications batch created',
  );

  const clickUrl = buildClickUrl('/notifications');
  const broadcastTimestamp = new Date().toISOString();
  const sseMessages: SSEMessage[] = [];

  for (let i = 0; i < insertedDocs.length; i++) {
    const doc = insertedDocs[i];
    const entry = resolvedEntries[i];
    if (!doc || !entry) continue;

    const {
      targetType,
      targetIds = [],
      title,
      body,
      type,
      data = {},
      sendPush = true,
    } = entry.options;

    if (sendPush) {
      for (const user of entry.targetUsers) {
        const topic = user.ntfyTopic;
        if (topic) {
          void publishToNtfy({
            topic,
            title,
            message: body,
            priority: type === 'emergency' ? 5 : 3,
            click: clickUrl,
            tags:
              type === 'emergency'
                ? 'rotating_light'
                : type === 'payment_verified'
                  ? 'white_check_mark'
                  : 'bell',
          }).catch((err) => {
            logger.error({ err, userId: String(user._id) }, 'ntfy push failed');
          });
        }
      }
    }

    const sseMessage: SSEMessage = {
      event: 'notification_created',
      data: {
        id: String(doc._id),
        targetType,
        targetIds,
        title,
        body,
        type,
        data,
        recipientUserIds: entry.recipientIds.map(String),
        unreadBy: entry.recipientIds.map(String),
        sentAt: doc.sentAt.toISOString(),
        createdAt: doc.createdAt.toISOString(),
      },
      timestamp: broadcastTimestamp,
    };

    sseMessages.push(sseMessage);
  }

  // One batched fanout persist for the whole batch (not one write per row).
  broadcastBatch(sseMessages);

  // Refresh admin sidebar badges once for the entire batch.
  if (insertedDocs.length > 0) {
    void broadcastBadgesUpdate();
  }

  return insertedDocs;
}

/**
 * Get unread notification count for a specific user.
 */
export async function getUnreadCount(userId: string): Promise<number> {
  return NotifModel.countDocuments({
    unreadBy: new mongoose.Types.ObjectId(userId),
    isArchived: { $ne: true },
  });
}

/**
 * Mark a notification as read by a specific user.
 */
export async function markAsRead(
  notificationId: string,
  userId: string,
): Promise<{ modifiedCount: number }> {
  const objectId = new mongoose.Types.ObjectId(userId);
  const result = await NotifModel.updateOne(
    { _id: notificationId, unreadBy: objectId },
    { $pull: { unreadBy: objectId } },
  );
  if (result.modifiedCount > 0) {
    void broadcastBadgesUpdate();
  }
  return { modifiedCount: result.modifiedCount };
}

/**
 * Mark all notifications as read for a specific user.
 */
export async function markAllAsRead(userId: string): Promise<{ modifiedCount: number }> {
  const objectId = new mongoose.Types.ObjectId(userId);
  const result = await NotifModel.updateMany(
    { unreadBy: objectId },
    { $pull: { unreadBy: objectId } },
  );
  if (result.modifiedCount > 0) {
    void broadcastBadgesUpdate();
  }
  return { modifiedCount: result.modifiedCount };
}

/**
 * Archive a single notification by ID (admin only). The record stays readable
 * by id for audit, but leaves every inbox and unread count.
 */
export async function archiveNotification(
  notificationId: string,
  archivedBy: string,
  reason?: string,
): Promise<{ found: boolean; alreadyArchived: boolean; archiveReason?: string }> {
  const doc = await NotifModel.findById(notificationId);
  if (!doc) return { found: false, alreadyArchived: false };
  const alreadyArchived = doc.isArchived === true;
  if (!alreadyArchived) {
    doc.isArchived = true;
    doc.archivedAt = new Date();
    doc.archivedBy = new mongoose.Types.ObjectId(archivedBy);
    doc.archiveReason = reason?.slice(0, 500) || 'Archived by admin';
    await doc.save();
    void broadcastBadgesUpdate();
  }
  return { found: true, alreadyArchived, archiveReason: doc.archiveReason };
}

export function serializeNotification(
  doc: INotificationDocument,
  viewerUserId?: string,
): Record<string, unknown> {
  const plain =
    typeof (doc as any).toJSON === 'function'
      ? (doc as any).toJSON()
      : typeof (doc as any).toObject === 'function'
        ? (doc as any).toObject()
        : { ...(doc as any) };

  const unreadBy = Array.isArray(plain.unreadBy)
    ? plain.unreadBy.map((id: unknown) => String(id))
    : [];
  const recipientUserIds = Array.isArray(plain.recipientUserIds)
    ? plain.recipientUserIds.map((id: unknown) => String(id))
    : [];

  const result: Record<string, unknown> = {
    ...plain,
    id: String(plain.id ?? plain._id ?? ''),
    unreadBy,
    recipientUserIds,
  };

  // F2: derive isRead for the requesting user from unreadBy membership
  if (viewerUserId) {
    result.isRead = !unreadBy.includes(viewerUserId);
  }

  return result;
}

/**
 * List notifications for a user with pagination.
 * Admin: full broadcast history (optional type / unreadOnly filters).
 * Non-admin (F1): history via recipientUserIds (fallback unreadBy for legacy docs);
 *   use unreadOnly=true or status=unread for inbox-only.
 */
export async function listNotifications(
  userId: string,
  role: string,
  page: number,
  limit: number,
  options?: ListNotificationOptions,
): Promise<{ notifications: Record<string, unknown>[]; total: number }> {
  const objectId = new mongoose.Types.ObjectId(userId);
  const filter: Record<string, any> = { isArchived: { $ne: true }, archivedAt: null };

  const wantUnreadOnly =
    options?.status === 'unread' || (options?.unreadOnly === true && options?.status !== 'all');

  if (role !== 'admin') {
    if (wantUnreadOnly) {
      filter.unreadBy = objectId;
    } else {
      // History: user was a recipient (new docs) OR still/ever in unreadBy (legacy)
      filter.$or = [{ recipientUserIds: objectId }, { unreadBy: objectId }];
    }
  } else if (wantUnreadOnly) {
    filter.unreadBy = objectId;
  }

  if (options?.type) {
    filter.type = options.type;
  }

  const total = await NotifModel.countDocuments(filter);
  const results = await NotifModel.find(filter)
    .sort({ sentAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .exec();

  const notifications = results.map((doc: INotificationDocument) =>
    serializeNotification(doc, userId),
  );

  return { notifications, total };
}
