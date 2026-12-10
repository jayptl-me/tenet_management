import {
  generateMonthlyInvoices,
  getCurrentMonth,
  type GenerateInvoicesResult,
} from './invoice.service.js';
import { createNotification } from './notification.service.js';
import { Payment } from '../models/payment.js';
import { Invoice } from '../models/invoice.js';
import { Tenant } from '../models/tenant.js';
import { WashingMachine } from '../models/washingMachine.js';
import { broadcast } from '../lib/eventBus.js';
import { broadcastBadgesUpdate } from '../lib/broadcast-badges.js';
import { logger } from '../lib/logger.js';
import type { SSEMessage } from '@pg/types';

export type JobTriggerSource = 'cron' | 'http';

export type BackgroundJobName =
  | 'generate-invoices'
  | 'send-reminders'
  | 'overdue-check'
  | 'meal-prompts'
  | 'release-washing-machines';

export interface MonthlyInvoiceJobResult extends GenerateInvoicesResult {
  month: string;
}

export interface PaymentReminderFailure {
  userId: string;
  reason: string;
}

export interface PaymentRemindersJobResult {
  month: string;
  remindersLoggedCount: number;
  notificationsDispatched: number;
  paymentsMarkedOverdue: number;
  invoicesMarkedOverdue: number;
  failedReminders: PaymentReminderFailure[];
}

export interface DailyOverdueCheckJobResult {
  paymentsOverdue: number;
  invoicesOverdue: number;
}

export interface MealFeedbackPromptsJobResult {
  tenantsPromptedCount: number;
}

export interface WashingMachineReleaseJobResult {
  releasedCount: number;
}

const MAX_ALERT_TITLE_LEN = 200;
const MAX_ALERT_BODY_LEN = 2000;

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 3)}...`;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return String(err);
}

async function safeDispatchAdminAlert(
  title: string,
  body: string,
  data: Record<string, string>,
): Promise<boolean> {
  try {
    await createNotification({
      targetType: 'admins',
      title: truncateText(title, MAX_ALERT_TITLE_LEN),
      body: truncateText(body, MAX_ALERT_BODY_LEN),
      type: 'system_alert',
      data,
      sendPush: true,
    });
    return true;
  } catch (err: unknown) {
    logger.error({ err, title, data }, 'Failed to dispatch admin system_alert notification');
    return false;
  }
}

function safeBroadcastJobEvent(
  event: 'job_completed' | 'job_failed',
  payload: Record<string, unknown>,
): void {
  try {
    const message: SSEMessage = {
      event,
      data: payload,
      timestamp: new Date().toISOString(),
    };
    broadcast(message);
  } catch (err: unknown) {
    logger.error({ err, event, payload }, 'Failed to broadcast job SSE event');
  }
}

async function safeBroadcastBadges(): Promise<void> {
  try {
    await broadcastBadgesUpdate();
  } catch (err: unknown) {
    logger.error({ err }, 'Failed to broadcast sidebar badges update after job');
  }
}

async function executeJob<TResult>(
  job: BackgroundJobName,
  source: JobTriggerSource,
  work: () => Promise<{
    result: TResult;
    mutated: boolean;
    alert?: {
      title: string;
      body: string;
      data?: Record<string, string>;
    };
  }>,
): Promise<TResult> {
  logger.info({ job, source }, `Starting background job: ${job}`);
  try {
    const { result, mutated, alert } = await work();

    let alertEmitted = false;
    if (alert) {
      alertEmitted = await safeDispatchAdminAlert(alert.title, alert.body, {
        job,
        source,
        ...alert.data,
      });
    }

    if (mutated || alertEmitted) {
      safeBroadcastJobEvent('job_completed', {
        job,
        source,
        result,
      });
      await safeBroadcastBadges();
    }

    logger.info({ job, source, mutated, alertEmitted }, `Completed background job: ${job}`);
    return result;
  } catch (err: unknown) {
    const reason = getErrorMessage(err);
    logger.error({ err, job, source }, `Background job failed: ${job}`);

    await safeDispatchAdminAlert(
      `Background Job Failed: ${job}`,
      `Job "${job}" triggered via ${source} failed with error: ${reason}`,
      { job, source, error: truncateText(reason, 500) },
    );

    safeBroadcastJobEvent('job_failed', {
      job,
      source,
      error: reason,
    });
    await safeBroadcastBadges();

    throw err;
  }
}

/**
 * 1st of month at 9 AM (or HTTP trigger): Generate monthly invoices for all active tenants.
 */
export async function runMonthlyInvoiceGenerationJob(
  source: JobTriggerSource,
  month: string = getCurrentMonth(),
): Promise<MonthlyInvoiceJobResult> {
  return executeJob('generate-invoices', source, async () => {
    const batchResult = await generateMonthlyInvoices(month);
    const result: MonthlyInvoiceJobResult = {
      month,
      ...batchResult,
    };

    const hasFailures = result.failedTenants.length > 0;
    const hasWarnings = result.electricityWarnings.length > 0;

    let alert: { title: string; body: string; data: Record<string, string> } | undefined;

    if (hasFailures || hasWarnings) {
      const parts: string[] = [
        `Monthly invoice generation for ${month} (${source}) finished with ${result.generated} generated, ${result.skipped} skipped, ${result.errors} failed, and ${result.electricityWarnings.length} electricity warning(s).`,
      ];

      if (hasFailures) {
        const failureLines = result.failedTenants.map(
          (item) => `Tenant ${item.tenantId}: ${item.reason}`,
        );
        parts.push(`Failed tenants: ${failureLines.join('; ')}`);
      }

      if (hasWarnings) {
        const warningLines = result.electricityWarnings.map(
          (item) => `Tenant ${item.tenantId}: ${item.reason}`,
        );
        parts.push(`Electricity calculation warnings: ${warningLines.join('; ')}`);
      }

      alert = {
        title: `Invoice Batch Alert (${month})`,
        body: parts.join(' '),
        data: {
          month,
          generated: String(result.generated),
          errors: String(result.errors),
          electricityWarnings: String(result.electricityWarnings.length),
        },
      };
    }

    return {
      result,
      mutated: result.generated > 0,
      alert,
    };
  });
}

/**
 * 5th, 10th, 15th at 10 AM (or HTTP trigger): Send payment reminders and mark past-due records overdue.
 */
export async function runPaymentRemindersJob(
  source: JobTriggerSource,
  month: string = getCurrentMonth(),
): Promise<PaymentRemindersJobResult> {
  return executeJob('send-reminders', source, async () => {
    const overduePayments = await (Payment.find({
      status: { $in: ['pending', 'overdue'] },
      month,
    })
      .populate({
        path: 'tenantId',
        populate: { path: 'userId', select: 'name phone' },
      })
      .lean() as unknown as Promise<Array<Record<string, unknown>>>);

    logger.info({ count: overduePayments.length, month, source }, 'Dispatching payment reminders');

    const userIds = new Set<string>();
    for (const payment of overduePayments) {
      const t = payment.tenantId as { userId?: { _id?: unknown } } | null;
      if (t?.userId?._id) {
        userIds.add(String(t.userId._id));
      }
    }

    let notificationsDispatched = 0;
    const failedReminders: PaymentReminderFailure[] = [];

    for (const userId of userIds) {
      try {
        await createNotification({
          targetType: 'individual',
          targetIds: [userId],
          title: 'Payment Reminder',
          body: `You have pending or overdue dues for ${month}. Please settle your payment to avoid late penalties.`,
          type: 'payment_reminder',
          data: { month },
          sendPush: true,
        });
        notificationsDispatched++;
      } catch (err: unknown) {
        const reason = getErrorMessage(err);
        logger.error({ err, userId, month, source }, 'Failed to dispatch payment reminder');
        failedReminders.push({ userId, reason });
      }
    }

    const now = new Date();
    const [paymentUpdate, invoiceUpdate] = await Promise.all([
      Payment.updateMany(
        { status: 'pending', dueDate: { $lt: now }, month },
        { status: 'overdue' },
      ),
      Invoice.updateMany({ status: 'sent', dueDate: { $lt: now }, month }, { status: 'overdue' }),
    ]);

    const result: PaymentRemindersJobResult = {
      month,
      remindersLoggedCount: overduePayments.length,
      notificationsDispatched,
      paymentsMarkedOverdue: paymentUpdate.modifiedCount,
      invoicesMarkedOverdue: invoiceUpdate.modifiedCount,
      failedReminders,
    };

    const hasOverdueTransitions =
      result.paymentsMarkedOverdue > 0 || result.invoicesMarkedOverdue > 0;
    const hasFailedReminders = result.failedReminders.length > 0;

    let alert: { title: string; body: string; data: Record<string, string> } | undefined;
    if (hasOverdueTransitions || hasFailedReminders) {
      const parts: string[] = [
        `Payment reminder job for ${month} (${source}) dispatched ${notificationsDispatched} reminder(s), marked ${result.paymentsMarkedOverdue} payment(s) overdue, and marked ${result.invoicesMarkedOverdue} invoice(s) overdue.`,
      ];
      if (hasFailedReminders) {
        const failureLines = result.failedReminders.map(
          (item) => `User ${item.userId}: ${item.reason}`,
        );
        parts.push(`Failed reminder dispatches: ${failureLines.join('; ')}`);
      }
      alert = {
        title: `Payment Reminder Update (${month})`,
        body: parts.join(' '),
        data: {
          month,
          paymentsMarkedOverdue: String(result.paymentsMarkedOverdue),
          invoicesMarkedOverdue: String(result.invoicesMarkedOverdue),
          failedReminders: String(result.failedReminders.length),
        },
      };
    }

    return {
      result,
      mutated: notificationsDispatched > 0 || hasOverdueTransitions,
      alert,
    };
  });
}

/**
 * Daily at 8 AM (or HTTP trigger): Mark past-due pending payments and sent invoices as overdue.
 */
export async function runDailyOverdueCheckJob(
  source: JobTriggerSource,
): Promise<DailyOverdueCheckJobResult> {
  return executeJob('overdue-check', source, async () => {
    const now = new Date();
    const [paymentResult, invoiceResult] = await Promise.all([
      Payment.updateMany({ status: 'pending', dueDate: { $lt: now } }, { status: 'overdue' }),
      // Never clobber partial: partially paid past-due stays partial for UI filters.
      Invoice.updateMany({ status: 'sent', dueDate: { $lt: now } }, { status: 'overdue' }),
    ]);

    const result: DailyOverdueCheckJobResult = {
      paymentsOverdue: paymentResult.modifiedCount,
      invoicesOverdue: invoiceResult.modifiedCount,
    };

    const hasOverdueTransitions = result.paymentsOverdue > 0 || result.invoicesOverdue > 0;

    const alert = hasOverdueTransitions
      ? {
          title: 'Daily Overdue Check Alert',
          body: `Daily overdue check (${source}) marked ${result.paymentsOverdue} payment(s) and ${result.invoicesOverdue} invoice(s) as overdue.`,
          data: {
            paymentsOverdue: String(result.paymentsOverdue),
            invoicesOverdue: String(result.invoicesOverdue),
          },
        }
      : undefined;

    return {
      result,
      mutated: hasOverdueTransitions,
      alert,
    };
  });
}

/**
 * Noon and 7 PM (or HTTP trigger): Prompt active residents for meal feedback.
 */
export async function runMealFeedbackPromptsJob(
  source: JobTriggerSource,
): Promise<MealFeedbackPromptsJobResult> {
  return executeJob('meal-prompts', source, async () => {
    const activeTenants = await (Tenant.find({ isActive: true })
      .populate('userId', 'name')
      .lean() as unknown as Promise<Array<Record<string, unknown>>>);

    logger.info({ count: activeTenants.length, source }, 'Dispatching meal feedback prompt');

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
      result: {
        tenantsPromptedCount: activeTenants.length,
      },
      mutated: activeTenants.length > 0,
    };
  });
}

/**
 * Every minute (or HTTP trigger): Release expired washing machine timers.
 * Zero-change runs emit no notifications and no SSE broadcasts.
 */
export async function runWashingMachineTimerReleaseJob(
  source: JobTriggerSource,
): Promise<WashingMachineReleaseJobResult> {
  return executeJob('release-washing-machines', source, async () => {
    const updateResult = await WashingMachine.updateMany(
      {
        status: 'in_use',
        timerEndsAt: { $lte: new Date() },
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

    if (updateResult.modifiedCount > 0) {
      logger.info(
        { released: updateResult.modifiedCount, source },
        'Expired washing machine timers released',
      );
    }

    return {
      result: {
        releasedCount: updateResult.modifiedCount,
      },
      mutated: updateResult.modifiedCount > 0,
    };
  });
}
