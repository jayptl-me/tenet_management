import mongoose from 'mongoose';
import { startOfTodayInTZ } from '../lib/dates.js';
import { logger } from '../lib/logger.js';
import { formatHumanMonth } from '../lib/presentation.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Tenant } from '../models/tenant.js';
import {
  createNotificationsBatch,
  type CreateNotificationOptions,
} from './notification.service.js';

const BATCH_CHUNK_SIZE = 500;

export interface DailyOverdueCheckResult {
  paymentsOverdue: number;
  invoicesOverdue: number;
  invoicesNotified: number;
}

export interface MonthlyOverdueSweepResult {
  paymentsMarkedOverdue: number;
  invoicesMarkedOverdue: number;
  invoicesNotified: number;
}

export interface PaymentRemindersResult {
  remindersLoggedCount: number;
  notificationsDispatched: number;
  paymentsMarkedOverdue: number;
  invoicesMarkedOverdue: number;
  invoicesNotified: number;
}

/**
 * Loads `tenantId -> userId` mappings for a set of tenant IDs in chunked
 * `$in` queries instead of issuing one `Tenant.findById` per item.
 */
async function loadTenantUserMap(rawTenantIds: unknown[]): Promise<Map<string, string>> {
  const uniqueTenantIdSet = new Set<string>();
  for (const rawId of rawTenantIds) {
    const trimmed = String(rawId ?? '').trim();
    if (trimmed && mongoose.isValidObjectId(trimmed)) {
      uniqueTenantIdSet.add(trimmed);
    }
  }

  const tenantUserMap = new Map<string, string>();
  const uniqueTenantIds = Array.from(uniqueTenantIdSet);
  for (let i = 0; i < uniqueTenantIds.length; i += BATCH_CHUNK_SIZE) {
    const chunk = uniqueTenantIds.slice(i, i + BATCH_CHUNK_SIZE);
    const tenants = (await Tenant.find({ _id: { $in: chunk } })
      .select('_id userId')
      .lean()) as unknown as Array<{ _id?: unknown; userId?: unknown }>;
    for (const tenant of tenants) {
      if (tenant._id && tenant.userId) {
        tenantUserMap.set(String(tenant._id), String(tenant.userId));
      }
    }
  }

  return tenantUserMap;
}

/**
 * Tells the tenants of the invoices that just went overdue in a single batched
 * dispatch.
 *
 * The rows are captured BEFORE the bulk write, so a notification always names
 * an invoice the write really moved. The recipient is the tenant's own user,
 * resolved from the tenant record in batched queries, never from a
 * client-supplied id. Notification errors are caught and logged so a failed
 * notification never undoes or fails the overdue status update.
 */
export async function notifyOverdueInvoices(
  invoices: Array<Record<string, unknown>>,
): Promise<void> {
  if (invoices.length === 0) return;

  try {
    const tenantUserMap = await loadTenantUserMap(invoices.map((invoice) => invoice.tenantId));
    const notifications: CreateNotificationOptions[] = [];

    for (const invoice of invoices) {
      const invoiceId = String(invoice._id ?? '');
      const tenantId = String(invoice.tenantId ?? '');
      const userId = tenantUserMap.get(tenantId);
      if (!userId) {
        logger.warn(
          { invoiceId, tenantId },
          'Overdue invoice notification skipped: tenant has no user',
        );
        continue;
      }

      const invoiceNumber = String(invoice.invoiceNumber ?? '');
      const month = String(invoice.month ?? '');
      notifications.push({
        targetType: 'individual',
        targetIds: [userId],
        title: 'Invoice overdue',
        body:
          `Your invoice ${invoiceNumber} for ${formatHumanMonth(month)} is now overdue. ` +
          `Please settle the pending amount.`,
        type: 'payment_reminder',
        data: { invoiceId, invoiceNumber, month },
        sendPush: true,
      });
    }

    if (notifications.length > 0) {
      await createNotificationsBatch(notifications);
    }
  } catch (err) {
    logger.error(
      { err, invoiceCount: invoices.length },
      'Failed to notify tenants about overdue invoices',
    );
  }
}

/**
 * Marks the past-due invoices and pending payments of one month overdue in
 * parallel and notifies the affected tenants in batch.
 *
 * Preserves `partial` invoice statuses for accounting integrity.
 */
export async function runMonthlyOverdueSweep(
  month: string,
  now: Date = new Date(),
): Promise<MonthlyOverdueSweepResult> {
  const overdueCutoff = startOfTodayInTZ(now);

  // Capture invoices before the bulk write so notifications always match
  // invoices that actually transitioned from 'sent' to 'overdue'.
  const invoicesGoingOverdue = (await Invoice.find({
    status: 'sent',
    dueDate: { $lt: overdueCutoff },
    month,
  })
    .select('_id invoiceNumber month tenantId')
    .lean()) as unknown as Array<Record<string, unknown>>;

  const [paymentResult, invoiceResult] = await Promise.all([
    Payment.updateMany(
      { status: 'pending', dueDate: { $lt: overdueCutoff }, month },
      { status: 'overdue' },
    ),
    // Never clobber partial: partially paid past-due stays partial for UI filters.
    Invoice.updateMany(
      { status: 'sent', dueDate: { $lt: overdueCutoff }, month },
      { status: 'overdue' },
    ),
  ]);

  await notifyOverdueInvoices(invoicesGoingOverdue);

  return {
    paymentsMarkedOverdue: paymentResult.modifiedCount,
    invoicesMarkedOverdue: invoiceResult.modifiedCount,
    invoicesNotified: invoicesGoingOverdue.length,
  };
}

/**
 * Marks every past-due `sent` invoice and `pending` payment overdue in
 * parallel and notifies the affected tenants in batch.
 *
 * Preserves `partial` invoice statuses for accounting integrity.
 */
export async function runDailyOverdueCheck(
  now: Date = new Date(),
): Promise<DailyOverdueCheckResult> {
  const overdueCutoff = startOfTodayInTZ(now);

  // Capture invoices before the bulk write so notifications always match
  // invoices that actually transitioned from 'sent' to 'overdue'.
  const invoicesGoingOverdue = (await Invoice.find({
    status: 'sent',
    dueDate: { $lt: overdueCutoff },
  })
    .select('_id invoiceNumber month tenantId')
    .lean()) as unknown as Array<Record<string, unknown>>;

  const [paymentResult, invoiceResult] = await Promise.all([
    Payment.updateMany(
      { status: 'pending', dueDate: { $lt: overdueCutoff } },
      { status: 'overdue' },
    ),
    // Never clobber partial: partially paid past-due stays partial for UI filters.
    Invoice.updateMany({ status: 'sent', dueDate: { $lt: overdueCutoff } }, { status: 'overdue' }),
  ]);

  await notifyOverdueInvoices(invoicesGoingOverdue);

  return {
    paymentsOverdue: paymentResult.modifiedCount,
    invoicesOverdue: invoiceResult.modifiedCount,
    invoicesNotified: invoicesGoingOverdue.length,
  };
}

/**
 * Dispatches batched payment reminders to all unique tenants with pending or
 * overdue payments for `month`, then runs the monthly overdue sweep.
 */
export async function runPaymentReminders(
  month: string,
  now: Date = new Date(),
): Promise<PaymentRemindersResult> {
  const overduePayments = (await Payment.find({
    status: { $in: ['pending', 'overdue'] },
    month,
  })
    .select('tenantId')
    .lean()) as unknown as Array<Record<string, unknown>>;

  const tenantUserMap = await loadTenantUserMap(overduePayments.map((payment) => payment.tenantId));

  const userIds = new Set<string>();
  for (const payment of overduePayments) {
    const tenantId = String(payment.tenantId ?? '');
    const userId = tenantUserMap.get(tenantId);
    if (userId) {
      userIds.add(userId);
    }
  }

  const reminderItems: CreateNotificationOptions[] = Array.from(userIds).map((userId) => ({
    targetType: 'individual',
    targetIds: [userId],
    title: 'Payment Reminder',
    body: `You have pending or overdue dues for ${formatHumanMonth(month)}. Please settle your payment to avoid late penalties.`,
    type: 'payment_reminder',
    data: { month },
    sendPush: true,
  }));

  let notificationsDispatched = 0;
  if (reminderItems.length > 0) {
    try {
      const inserted = await createNotificationsBatch(reminderItems);
      notificationsDispatched = inserted.length;
    } catch (err) {
      logger.error({ err, month }, 'Failed to dispatch payment reminder notifications');
    }
  }

  const sweepResult = await runMonthlyOverdueSweep(month, now);

  return {
    remindersLoggedCount: overduePayments.length,
    notificationsDispatched,
    paymentsMarkedOverdue: sweepResult.paymentsMarkedOverdue,
    invoicesMarkedOverdue: sweepResult.invoicesMarkedOverdue,
    invoicesNotified: sweepResult.invoicesNotified,
  };
}
