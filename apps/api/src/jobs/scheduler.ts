import cron, { type ScheduledTask } from 'node-cron';
import { dateStringInTZ, monthStringInTZ, PG_TIMEZONE, startOfTodayInTZ } from '../lib/dates.js';
import { generateMonthlyInvoices, getCurrentMonth } from '../services/invoice.service.js';
import { createNotification } from '../services/notification.service.js';
import { Payment } from '../models/payment.js';
import { Invoice } from '../models/invoice.js';
import { Tenant } from '../models/tenant.js';
import { WashingMachine } from '../models/washingMachine.js';
import { logger } from '../lib/logger.js';
import { formatHumanMonth } from '../lib/presentation.js';
import { withJobLease } from '../lib/jobLease.js';
import {
  dispatchPendingWebhooks,
  type WebhookDispatchOptions,
} from '../services/webhook.service.js';

// ── Whether cron jobs are running ───────────────────────
let isRunning = false;
const scheduledTasks: ScheduledTask[] = [];

export interface ScheduledJobRunOptions {
  ownerId?: string;
  now?: Date;
}

const hourFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: PG_TIMEZONE,
  hour: '2-digit',
  hour12: false,
});

function hourStringInTZ(at: Date): string {
  const raw = Number(hourFormatter.format(at));
  return String(raw === 24 ? 0 : raw).padStart(2, '0');
}

function minuteWindowKey(at: Date): string {
  return at.toISOString().slice(0, 16);
}

/**
 * Tells the tenants of the invoices that just went overdue.
 *
 * The rows are captured BEFORE the bulk write, so a notification always names
 * an invoice the write really moved. The recipient is the tenant's own user,
 * resolved from the tenant record, never from a client-supplied id. Every send
 * has its own try/catch: a failed push never undoes the overdue write.
 */
async function notifyOverdueInvoices(invoices: Array<Record<string, unknown>>): Promise<void> {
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
export async function runMonthlyOverdueSweep(month: string): Promise<void> {
  const now = new Date();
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

  await Payment.updateMany(
    { status: 'pending', dueDate: { $lt: overdueCutoff }, month },
    { status: 'overdue' },
  );

  await Invoice.updateMany(
    { status: 'sent', dueDate: { $lt: overdueCutoff }, month },
    { status: 'overdue' },
  );

  await notifyOverdueInvoices(invoicesGoingOverdue);
}

/**
 * Marks every past-due invoice overdue and tells the tenants.
 *
 * The rows are captured BEFORE the bulk write, so a notification always names
 * an invoice the write really moved.
 */
export async function runDailyOverdueCheck(): Promise<void> {
  const now = new Date();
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

  logger.info(
    {
      paymentsOverdue: paymentResult.modifiedCount,
      invoicesOverdue: invoiceResult.modifiedCount,
      invoicesNotified: invoicesGoingOverdue.length,
    },
    'Daily overdue check complete',
  );
}

// ── Leased Scheduled Job Runners ────────────────────────

export async function runScheduledMonthlyInvoices(
  options: ScheduledJobRunOptions = {},
): Promise<boolean> {
  const now = options.now ?? new Date();
  const month = options.now ? monthStringInTZ(now) : getCurrentMonth();

  const outcome = await withJobLease(
    {
      jobName: 'monthly-invoices',
      windowKey: month,
      leaseDurationMs: 15 * 60 * 1000,
      ownerId: options.ownerId,
      now,
    },
    async () => {
      logger.info({ month }, 'Starting monthly invoice generation (cron)');
      const result = await generateMonthlyInvoices(month);
      logger.info({ month, ...result }, 'Monthly invoice generation complete');
    },
  );
  return outcome.executed;
}

export async function runScheduledPaymentReminders(
  options: ScheduledJobRunOptions = {},
): Promise<boolean> {
  const now = options.now ?? new Date();
  const month = options.now ? monthStringInTZ(now) : getCurrentMonth();
  const windowKey = dateStringInTZ(now);

  const outcome = await withJobLease(
    {
      jobName: 'payment-reminders',
      windowKey,
      leaseDurationMs: 15 * 60 * 1000,
      ownerId: options.ownerId,
      now,
    },
    async () => {
      logger.info({ month }, 'Running payment reminder job');
      const overduePayments = await (Payment.find({
        status: { $in: ['pending', 'overdue'] },
        month,
      })
        .populate({
          path: 'tenantId',
          populate: { path: 'userId', select: 'name phone' },
        })
        .lean() as unknown as Array<Record<string, unknown>>);

      logger.info({ count: overduePayments.length, month }, 'Dispatching payment reminders');

      const userIds = new Set<string>();
      for (const payment of overduePayments) {
        const t = payment.tenantId as { userId?: { _id?: unknown } } | null;
        if (t?.userId?._id) {
          userIds.add(String(t.userId._id));
        }
      }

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
        } catch (err) {
          logger.error({ err, userId }, 'Failed to dispatch scheduled payment reminder');
        }
      }

      // Mark pending as overdue if past due date
      await runMonthlyOverdueSweep(month);
    },
  );
  return outcome.executed;
}

export async function runScheduledDailyOverdueCheck(
  options: ScheduledJobRunOptions = {},
): Promise<boolean> {
  const now = options.now ?? new Date();
  const windowKey = dateStringInTZ(now);

  const outcome = await withJobLease(
    {
      jobName: 'daily-overdue-check',
      windowKey,
      leaseDurationMs: 15 * 60 * 1000,
      ownerId: options.ownerId,
      now,
    },
    async () => {
      logger.info('Running daily overdue check');
      await runDailyOverdueCheck();
    },
  );
  return outcome.executed;
}

export async function runScheduledMealFeedbackPrompt(
  options: ScheduledJobRunOptions = {},
): Promise<boolean> {
  const now = options.now ?? new Date();
  const windowKey = `${dateStringInTZ(now)}T${hourStringInTZ(now)}`;

  const outcome = await withJobLease(
    {
      jobName: 'meal-feedback-prompt',
      windowKey,
      leaseDurationMs: 10 * 60 * 1000,
      ownerId: options.ownerId,
      now,
    },
    async () => {
      logger.info('Running meal feedback prompt job');
      const activeTenants = await (Tenant.find({ isActive: true })
        .populate('userId', 'name')
        .lean() as unknown as Array<Record<string, unknown>>);

      logger.info({ count: activeTenants.length }, 'Dispatching meal feedback prompt');

      if (activeTenants.length > 0) {
        await createNotification({
          targetType: 'all',
          title: 'Meal Feedback Prompt',
          body: 'How was your recent meal? Please share your rating and feedback in the meal menu.',
          type: 'meal_feedback',
          sendPush: true,
        });
      }
    },
  );
  return outcome.executed;
}

export async function runScheduledWashingMachineExpiry(
  options: ScheduledJobRunOptions = {},
): Promise<boolean> {
  const now = options.now ?? new Date();
  const windowKey = minuteWindowKey(now);

  const outcome = await withJobLease(
    {
      jobName: 'washing-machine-expiry',
      windowKey,
      leaseDurationMs: 50 * 1000,
      completedRetentionMs: 120 * 1000,
      ownerId: options.ownerId,
      now,
    },
    async () => {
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

      if (result.modifiedCount > 0) {
        logger.info({ released: result.modifiedCount }, 'Expired washing machine timers released');
      }
    },
  );
  return outcome.executed;
}

export async function runScheduledWebhookDispatch(
  options: ScheduledJobRunOptions & WebhookDispatchOptions = {},
): Promise<boolean> {
  const now = options.now ?? new Date();
  const windowKey = minuteWindowKey(now);

  const outcome = await withJobLease(
    {
      jobName: 'webhook-dispatch',
      windowKey,
      leaseDurationMs: 50 * 1000,
      completedRetentionMs: 60 * 1000,
      ownerId: options.ownerId,
      now,
    },
    async () => {
      const summary = await dispatchPendingWebhooks({
        now,
        batchSize: options.batchSize,
        timeoutMs: options.timeoutMs,
        baseBackoffMs: options.baseBackoffMs,
        fetchFn: options.fetchFn,
        dnsLookup: options.dnsLookup,
        isProduction: options.isProduction,
      });
      if (summary.processed > 0) {
        logger.info(summary, 'Scheduled webhook dispatch batch complete');
      }
    },
  );
  return outcome.executed;
}

/**
 * Starts all scheduled cron jobs. Called once at server startup when
 * ENABLE_IN_PROCESS_CRON is true.
 */
export function startScheduler(): void {
  if (isRunning) {
    logger.warn('Scheduler already running');
    return;
  }

  // ── 1st of month at 9 AM: Generate invoices ───────────
  scheduledTasks.push(
    cron.schedule('0 9 1 * *', async () => {
      try {
        await runScheduledMonthlyInvoices();
      } catch (err) {
        logger.error({ err }, 'Monthly invoice generation failed');
      }
    }),
  );

  // ── 5th, 10th, 15th at 10 AM: Payment reminders ───────
  scheduledTasks.push(
    cron.schedule('0 10 5,10,15 * *', async () => {
      try {
        await runScheduledPaymentReminders();
      } catch (err) {
        logger.error({ err }, 'Payment reminder job failed');
      }
    }),
  );

  // ── Daily at 8 AM: Mark overdue ──────────────────────
  scheduledTasks.push(
    cron.schedule('0 8 * * *', async () => {
      try {
        await runScheduledDailyOverdueCheck();
      } catch (err) {
        logger.error({ err }, 'Daily overdue check failed');
      }
    }),
  );

  // ── Noon & 7 PM: Meal feedback prompt ────────────────
  scheduledTasks.push(
    cron.schedule('0 12,19 * * *', async () => {
      try {
        await runScheduledMealFeedbackPrompt();
      } catch (err) {
        logger.error({ err }, 'Meal feedback prompt job failed');
      }
    }),
  );

  // ── Every minute: Release expired washing machine timers ─────
  scheduledTasks.push(
    cron.schedule('* * * * *', async () => {
      try {
        await runScheduledWashingMachineExpiry();
      } catch (err) {
        logger.error({ err }, 'Washing machine timer expiry job failed');
      }
    }),
  );

  // ── Every minute: Dispatch pending webhook outbox deliveries ─
  scheduledTasks.push(
    cron.schedule('* * * * *', async () => {
      try {
        await runScheduledWebhookDispatch();
      } catch (err) {
        logger.error({ err }, 'Scheduled webhook dispatch job failed');
      }
    }),
  );

  isRunning = true;
  logger.info('Scheduler started — all cron jobs registered');
}

export function isSchedulerRunning(): boolean {
  return isRunning;
}

/**
 * Stops all cron jobs. Called during graceful shutdown.
 */
export function stopScheduler(): void {
  for (const task of scheduledTasks) {
    task.stop();
  }
  scheduledTasks.length = 0;
  cron.getTasks().forEach((task) => task.stop());
  isRunning = false;
  logger.info('Scheduler stopped');
}
