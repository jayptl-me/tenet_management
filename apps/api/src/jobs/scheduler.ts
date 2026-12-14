import cron, { type ScheduledTask } from 'node-cron';
import { dateStringInTZ, monthStringInTZ, PG_TIMEZONE } from '../lib/dates.js';
import { generateMonthlyInvoices, getCurrentMonth } from '../services/invoice.service.js';
import { createNotification } from '../services/notification.service.js';
import {
  runDailyOverdueCheck as runDailyOverdueCheckService,
  runMonthlyOverdueSweep as runMonthlyOverdueSweepService,
  runPaymentReminders as runPaymentRemindersService,
} from '../services/billing-jobs.service.js';
import { Tenant } from '../models/tenant.js';
import { WashingMachine } from '../models/washingMachine.js';
import { logger } from '../lib/logger.js';
import { withJobLease } from '../lib/jobLease.js';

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
 * Marks the past-due invoices of one month overdue and tells the tenants.
 */
export async function runMonthlyOverdueSweep(month: string): Promise<void> {
  await runMonthlyOverdueSweepService(month);
}

/**
 * Marks every past-due invoice overdue and tells the tenants.
 */
export async function runDailyOverdueCheck(): Promise<void> {
  const result = await runDailyOverdueCheckService();

  logger.info(result, 'Daily overdue check complete');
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
      const result = await runPaymentRemindersService(month, now);
      logger.info(
        { count: result.remindersLoggedCount, month, ...result },
        'Dispatching payment reminders complete',
      );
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
