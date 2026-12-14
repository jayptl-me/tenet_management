import { startOfTodayInTZ } from '../lib/dates.js';
import { logger } from '../lib/logger.js';
import { formatHumanMonth } from '../lib/presentation.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Tenant } from '../models/tenant.js';
import { WashingMachine } from '../models/washingMachine.js';
import { createNotification } from '../services/notification.service.js';

export interface MonthlyOverdueSweepResult {
  paymentsMarkedOverdue: number;
  invoicesMarkedOverdue: number;
  invoicesNotified: number;
}

export interface DailyOverdueCheckResult {
  paymentsOverdue: number;
  invoicesOverdue: number;
  invoicesNotified: number;
}

export interface PaymentRemindersResult {
  remindersLoggedCount: number;
  notificationsDispatched: number;
  paymentsMarkedOverdue: number;
  invoicesMarkedOverdue: number;
  invoicesNotified: number;
}

export interface MealFeedbackPromptResult {
  tenantsPromptedCount: number;
}

export interface WashingMachineExpiryResult {
  releasedCount: number;
}

/**
 * Tells the tenants of the invoices that just went overdue.
 *
 * The rows are captured BEFORE the bulk write, so a notification always names
 * an invoice the write really moved. The recipient is the tenant's own user,
 * resolved from the tenant record, never from a client-supplied id. Every send
 * has its own try/catch: a failed push never undoes the overdue write.
 */
export async function notifyOverdueInvoices(
  invoices: Array<Record<string, unknown>>,
): Promise<void> {
  for (const invoice of invoices) {
    const invoiceId = String(invoice._id ?? '');
    try {
      const tenantRaw = await Tenant.findById(String(invoice.tenantId ?? ''))
        .select('userId')
        .lean();
      const userId = (tenantRaw as { userId?: unknown } | null)?.userId;
      if (!tenantRaw || !userId) {
        logger.warn(
          { invoiceId, tenantId: String(invoice.tenantId ?? '') },
          'Overdue invoice notification skipped: tenant has no user',
        );
        continue;
      }

      const invoiceNumber = String(invoice.invoiceNumber ?? '');
      const month = String(invoice.month ?? '');
      await createNotification({
        targetType: 'individual',
        targetIds: [String(userId)],
        title: 'Invoice overdue',
        body:
          `Your invoice ${invoiceNumber} for ${formatHumanMonth(month)} is now overdue. ` +
          `Please settle the pending amount.`,
        type: 'payment_reminder',
        data: { invoiceId, invoiceNumber, month },
        sendPush: true,
      });
    } catch (err) {
      logger.error({ err, invoiceId }, 'Failed to notify tenant about an overdue invoice');
    }
  }
}

/**
 * Marks the past-due invoices of one month overdue and tells the tenants.
 *
 * The rows are captured BEFORE the bulk write, so a notification always names
 * an invoice the write really moved.
 */
export async function executeMonthlyOverdueSweep(
  month: string,
  now: Date = new Date(),
): Promise<MonthlyOverdueSweepResult> {
  const overdueCutoff = startOfTodayInTZ(now);

  // The invoices the write below is about to move: captured before the write,
  // so the notification always names an invoice that really went overdue.
  const invoicesGoingOverdue = (await Invoice.find({
    status: 'sent',
    dueDate: { $lt: overdueCutoff },
    month,
  })
    .select('_id invoiceNumber month tenantId')
    .lean()) as unknown as Array<Record<string, unknown>>;

  const [paymentUpdate, invoiceUpdate] = await Promise.all([
    Payment.updateMany(
      { status: 'pending', dueDate: { $lt: overdueCutoff }, month },
      { status: 'overdue' },
    ),
    Invoice.updateMany(
      { status: 'sent', dueDate: { $lt: overdueCutoff }, month },
      { status: 'overdue' },
    ),
  ]);

  await notifyOverdueInvoices(invoicesGoingOverdue);

  return {
    paymentsMarkedOverdue: paymentUpdate.modifiedCount,
    invoicesMarkedOverdue: invoiceUpdate.modifiedCount,
    invoicesNotified: invoicesGoingOverdue.length,
  };
}

/**
 * Marks every past-due invoice overdue and tells the tenants.
 *
 * The rows are captured BEFORE the bulk write, so a notification always names
 * an invoice the write really moved.
 */
export async function executeDailyOverdueCheck(
  now: Date = new Date(),
): Promise<DailyOverdueCheckResult> {
  const overdueCutoff = startOfTodayInTZ(now);

  // The invoices the write below is about to move: captured before the write,
  // so the notification always names an invoice that really went overdue.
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
 * Dispatches payment reminders for pending or overdue dues in the target month,
 * then sweeps past-due payments and invoices for that month to overdue.
 */
export async function executePaymentReminders(
  month: string,
  now: Date = new Date(),
): Promise<PaymentRemindersResult> {
  const overduePayments = await (Payment.find({
    status: { $in: ['pending', 'overdue'] },
    month,
  })
    .populate({
      path: 'tenantId',
      populate: { path: 'userId', select: 'name phone' },
    })
    .lean() as unknown as Array<Record<string, unknown>>);

  const userIds = new Set<string>();
  for (const payment of overduePayments) {
    const t = payment.tenantId as { userId?: { _id?: unknown } } | null;
    if (t?.userId?._id) {
      userIds.add(String(t.userId._id));
    }
  }

  let notificationsDispatched = 0;
  for (const userId of userIds) {
    try {
      await createNotification({
        targetType: 'individual',
        targetIds: [userId],
        title: 'Payment Reminder',
        body: `You have pending or overdue dues for ${formatHumanMonth(month)}. Please settle your payment to avoid late penalties.`,
        type: 'payment_reminder',
        data: { month },
        sendPush: true,
      });
      notificationsDispatched++;
    } catch (err) {
      logger.error({ err, userId }, 'Failed to dispatch payment reminder notification');
    }
  }

  const sweep = await executeMonthlyOverdueSweep(month, now);

  return {
    remindersLoggedCount: overduePayments.length,
    notificationsDispatched,
    paymentsMarkedOverdue: sweep.paymentsMarkedOverdue,
    invoicesMarkedOverdue: sweep.invoicesMarkedOverdue,
    invoicesNotified: sweep.invoicesNotified,
  };
}

/**
 * Prompts active tenants to submit meal feedback.
 */
export async function executeMealFeedbackPrompt(): Promise<MealFeedbackPromptResult> {
  const activeTenants = await (Tenant.find({ isActive: true })
    .populate('userId', 'name')
    .lean() as unknown as Array<Record<string, unknown>>);

  if (activeTenants.length > 0) {
    await createNotification({
      targetType: 'all',
      title: 'Meal Feedback Prompt',
      body: 'How was your recent meal? Please share your rating and feedback in the meal menu.',
      type: 'meal_feedback',
      sendPush: true,
    });
  }

  return {
    tenantsPromptedCount: activeTenants.length,
  };
}

/**
 * Releases washing machines whose timer has expired as of `now`.
 */
export async function executeWashingMachineExpiry(
  now: Date = new Date(),
): Promise<WashingMachineExpiryResult> {
  const result = await WashingMachine.updateMany(
    {
      status: 'in_use',
      timerEndsAt: { $lte: now },
    },
    {
      $set: {
        status: 'available',
        currentUserId: null,
        claimedAt: null,
        timerEndsAt: null,
      },
    },
  );

  return {
    releasedCount: result.modifiedCount,
  };
}
