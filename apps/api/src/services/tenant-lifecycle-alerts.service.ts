/**
 * Shared tenant lifecycle alert dispatcher.
 *
 * Keeps residents and their linked guardians informed on room/bed transfers,
 * monthly rent edits, checkouts (with 30-day signed statement links), and
 * reinstatements. Every notification and email call is non-blocking and
 * error-handled so delivery outages never fail or roll back stay mutations.
 */
import { env } from '../lib/env.js';
import { signStatementToken } from '../lib/jwt.js';
import { logger } from '../lib/logger.js';
import { safeFilter } from '../lib/routeUtils.js';
import { Guardian } from '../models/guardian.js';
import { User } from '../models/user.js';
import { createNotification } from './notification.service.js';
import {
  sendCheckoutStatementEmail,
  sendReinstatementEmail,
  sendStatementLinkEmail,
  sendStayTermsUpdatedEmail,
} from './email.service.js';

export interface LifecycleRecipient {
  userId: string;
  name: string;
  email?: string;
}

export interface ResolvedLifecycleRecipients {
  residentName: string;
  userIds: string[];
  emailRecipients: LifecycleRecipient[];
}

const LOCAL_FALLBACK_HOSTS = new Set(['localhost', '127.0.0.1']);

export function resolveRequestOrigin(requestUrl?: string): string {
  if (env.PUBLIC_API_URL) {
    try {
      const configured = new URL(env.PUBLIC_API_URL);
      if (configured.protocol === 'http:' || configured.protocol === 'https:') {
        return configured.origin;
      }
    } catch {
      // Fall through to local fallback
    }
  }

  if (env.NODE_ENV !== 'production' && requestUrl) {
    try {
      const parsed = new URL(requestUrl);
      if (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        LOCAL_FALLBACK_HOSTS.has(parsed.hostname)
      ) {
        return parsed.origin;
      }
    } catch {
      // Fall through to default local API origin
    }
  }

  return `http://localhost:${env.PORT}`;
}

export function buildStatementDownloadUrl(token: string, origin?: string): string {
  const base = (origin || resolveRequestOrigin()).replace(/\/+$/, '');
  return `${base}/api/v1/tenants/statement.pdf?token=${encodeURIComponent(token)}`;
}

/**
 * Resolve the resident user and linked guardians for lifecycle notifications and emails.
 */
export async function resolveLifecycleRecipients(
  tenantId: string,
  residentUserId: string,
  options?: {
    includeInactiveGuardians?: boolean;
    onlyGuardianUserIds?: string[];
  },
): Promise<ResolvedLifecycleRecipients> {
  const residentUser = (await User.findById(residentUserId).select('_id name email').lean()) as {
    _id: unknown;
    name?: string;
    email?: string;
  } | null;

  const guardianFilter: Record<string, unknown> = {
    tenantId,
    archivedAt: null,
  };
  if (!options?.includeInactiveGuardians) {
    guardianFilter.isActive = true;
  }
  if (options?.onlyGuardianUserIds) {
    guardianFilter.userId = { $in: options.onlyGuardianUserIds };
  }

  const guardians = (await Guardian.find(safeFilter(guardianFilter))
    .select('userId name email')
    .lean()) as Array<{ userId?: unknown; name?: string; email?: string }>;

  const guardianUserIds = guardians.map((g) => (g.userId ? String(g.userId) : '')).filter(Boolean);

  const guardianUsers =
    guardianUserIds.length > 0
      ? ((await User.find({ _id: { $in: guardianUserIds } })
          .select('_id name email')
          .lean()) as Array<{ _id: unknown; name?: string; email?: string }>)
      : [];

  const guardianUserMap = new Map<string, { name?: string; email?: string }>();
  for (const u of guardianUsers) {
    guardianUserMap.set(String(u._id), { name: u.name, email: u.email });
  }

  const userIdSet = new Set<string>();
  const emailSeen = new Set<string>();
  const emailRecipients: LifecycleRecipient[] = [];

  const residentName = residentUser?.name?.trim() || 'Resident';
  if (residentUser?._id) {
    const uid = String(residentUser._id);
    userIdSet.add(uid);
    const email = residentUser.email?.trim().toLowerCase();
    if (email) {
      emailSeen.add(email);
      emailRecipients.push({ userId: uid, name: residentName, email });
    }
  }

  for (const g of guardians) {
    const uid = g.userId ? String(g.userId) : '';
    if (uid) userIdSet.add(uid);
    const u = uid ? guardianUserMap.get(uid) : undefined;
    const email = (u?.email || g.email)?.trim().toLowerCase();
    if (email && !emailSeen.has(email)) {
      emailSeen.add(email);
      emailRecipients.push({
        userId: uid,
        name: u?.name?.trim() || g.name?.trim() || 'Guardian',
        email,
      });
    }
  }

  return {
    residentName,
    userIds: Array.from(userIdSet),
    emailRecipients,
  };
}

export interface StayUpdatedAlertParams {
  tenantId: string;
  residentUserId: string;
  roomChanged: boolean;
  bedChanged: boolean;
  rentChanged: boolean;
  fromRoomLabel?: string;
  toRoomLabel?: string;
  fromBedId?: string;
  toBedId?: string;
  fromMonthlyRent?: number;
  toMonthlyRent?: number;
}

export async function dispatchStayUpdatedAlert(params: StayUpdatedAlertParams): Promise<void> {
  const {
    tenantId,
    residentUserId,
    roomChanged,
    bedChanged,
    rentChanged,
    fromRoomLabel,
    toRoomLabel,
    fromBedId,
    toBedId,
    fromMonthlyRent,
    toMonthlyRent,
  } = params;

  if (!roomChanged && !bedChanged && !rentChanged) return;

  try {
    const recipients = await resolveLifecycleRecipients(tenantId, residentUserId);
    const summaryLines: string[] = [];

    if (roomChanged || bedChanged) {
      const fromLocation = [
        fromRoomLabel ? `Room ${fromRoomLabel}` : null,
        fromBedId ? `Bed ${fromBedId}` : null,
      ]
        .filter(Boolean)
        .join(', ');
      const toLocation = [
        toRoomLabel ? `Room ${toRoomLabel}` : null,
        toBedId ? `Bed ${toBedId}` : null,
      ]
        .filter(Boolean)
        .join(', ');
      summaryLines.push(
        fromLocation && toLocation
          ? `Room assignment changed from ${fromLocation} to ${toLocation}.`
          : `Room assignment updated to ${toLocation || 'new assignment'}.`,
      );
    }

    if (rentChanged && toMonthlyRent !== undefined) {
      summaryLines.push(
        fromMonthlyRent !== undefined
          ? `Monthly rent updated from Rs ${fromMonthlyRent} to Rs ${toMonthlyRent}.`
          : `Monthly rent updated to Rs ${toMonthlyRent}.`,
      );
    }

    const title =
      roomChanged || bedChanged
        ? rentChanged
          ? 'Room assignment and monthly rent updated'
          : 'Room assignment updated'
        : 'Monthly rent updated';

    const body = `${recipients.residentName}: ${summaryLines.join(' ')}`;

    if (recipients.userIds.length > 0) {
      await createNotification({
        targetType: 'individual',
        targetIds: recipients.userIds,
        title,
        body,
        type: 'service_update',
        data: {
          event:
            roomChanged || bedChanged
              ? rentChanged
                ? 'stay_updated'
                : 'tenant_transfer'
              : 'rent_updated',
          tenantId,
        },
      });
    }

    await Promise.allSettled(
      recipients.emailRecipients.map((recipient) =>
        recipient.email
          ? sendStayTermsUpdatedEmail({
              email: recipient.email,
              recipientName: recipient.name,
              residentName: recipients.residentName,
              summaryLines,
            })
          : Promise.resolve(),
      ),
    );
  } catch (err) {
    logger.error({ err, tenantId }, 'Failed to dispatch stay update alert');
  }
}

export interface CheckoutAlertParams {
  tenantId: string;
  residentUserId: string;
  activeGuardianUserIds: string[];
  roomLabel?: string;
  moveOutDate?: Date | string | null;
  origin?: string;
}

export async function dispatchCheckoutAlert(
  params: CheckoutAlertParams,
): Promise<{ statementUrl?: string }> {
  const { tenantId, residentUserId, activeGuardianUserIds, roomLabel, moveOutDate, origin } =
    params;

  try {
    const token = await signStatementToken(tenantId);
    const statementUrl = buildStatementDownloadUrl(token, origin);

    const recipients = await resolveLifecycleRecipients(tenantId, residentUserId, {
      includeInactiveGuardians: true,
      onlyGuardianUserIds: activeGuardianUserIds,
    });

    const moveOutDateStr = moveOutDate
      ? new Date(moveOutDate).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    const body = `Stay closed for ${recipients.residentName} on ${moveOutDateStr}. Portal access is now deactivated and a 30-day final Statement of Account link has been emailed.`;

    if (recipients.userIds.length > 0) {
      await createNotification({
        targetType: 'individual',
        targetIds: recipients.userIds,
        title: 'Checkout confirmed',
        body,
        type: 'service_update',
        data: {
          event: 'tenant_checkout',
          tenantId,
        },
        includeInactive: true,
      });
    }

    await Promise.allSettled(
      recipients.emailRecipients.map((recipient) =>
        recipient.email
          ? sendCheckoutStatementEmail({
              email: recipient.email,
              recipientName: recipient.name,
              residentName: recipients.residentName,
              statementUrl,
              roomLabel,
              moveOutDate: moveOutDateStr,
            })
          : Promise.resolve(),
      ),
    );

    return { statementUrl };
  } catch (err) {
    logger.error({ err, tenantId }, 'Failed to dispatch checkout alert');
    return {};
  }
}

export interface ReinstatementAlertParams {
  tenantId: string;
  residentUserId: string;
  roomLabel: string;
  bedId: string;
}

export async function dispatchReinstatementAlert(params: ReinstatementAlertParams): Promise<void> {
  const { tenantId, residentUserId, roomLabel, bedId } = params;

  try {
    const recipients = await resolveLifecycleRecipients(tenantId, residentUserId);

    const body = `Stay reinstated for ${recipients.residentName} in ${roomLabel}, Bed ${bedId}. Portal access is active again.`;

    if (recipients.userIds.length > 0) {
      await createNotification({
        targetType: 'individual',
        targetIds: recipients.userIds,
        title: 'Stay reinstated',
        body,
        type: 'service_update',
        data: {
          event: 'tenant_reinstated',
          tenantId,
        },
      });
    }

    await Promise.allSettled(
      recipients.emailRecipients.map((recipient) =>
        recipient.email
          ? sendReinstatementEmail({
              email: recipient.email,
              recipientName: recipient.name,
              residentName: recipients.residentName,
              roomLabel,
              bedId,
            })
          : Promise.resolve(),
      ),
    );
  } catch (err) {
    logger.error({ err, tenantId }, 'Failed to dispatch reinstatement alert');
  }
}

export interface StatementLinkResendParams {
  tenantId: string;
  residentUserId: string;
  tenantIsActive: boolean;
  origin?: string;
}

export async function dispatchStatementLinkResend(params: StatementLinkResendParams): Promise<{
  statementUrl: string;
  expiresInDays: number;
  recipientsSent: number;
  recipientsFallback: number;
}> {
  const { tenantId, residentUserId, tenantIsActive, origin } = params;
  const token = await signStatementToken(tenantId);
  const statementUrl = buildStatementDownloadUrl(token, origin);

  const recipients = await resolveLifecycleRecipients(tenantId, residentUserId, {
    // Checked-out residents have deactivated guardians; still include non-archived linked guardians.
    includeInactiveGuardians: !tenantIsActive,
  });

  let recipientsSent = 0;
  let recipientsFallback = 0;

  const emailResults = await Promise.allSettled(
    recipients.emailRecipients.map((recipient) =>
      recipient.email
        ? sendStatementLinkEmail({
            email: recipient.email,
            recipientName: recipient.name,
            residentName: recipients.residentName,
            statementUrl,
          })
        : Promise.resolve({ sent: false, statementUrl }),
    ),
  );

  for (const res of emailResults) {
    if (res.status === 'fulfilled' && res.value.sent) {
      recipientsSent += 1;
    } else {
      recipientsFallback += 1;
    }
  }

  return {
    statementUrl,
    expiresInDays: 30,
    recipientsSent,
    recipientsFallback,
  };
}
