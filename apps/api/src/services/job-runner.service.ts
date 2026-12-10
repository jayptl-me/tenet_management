import os from 'node:os';
import crypto from 'node:crypto';
import { JobLock, type IJobLockDocument } from '../models/jobLock.js';
import { Payment } from '../models/payment.js';
import { Invoice } from '../models/invoice.js';
import { Tenant } from '../models/tenant.js';
import { WashingMachine } from '../models/washingMachine.js';
import { generateMonthlyInvoices, getCurrentMonth } from './invoice.service.js';
import { createNotification } from './notification.service.js';
import { logger } from '../lib/logger.js';

export type JobName =
  | 'generate-invoices'
  | 'overdue-check'
  | 'send-reminders'
  | 'meal-prompts'
  | 'release-washing-machines';

export interface GenerateInvoicesJobData {
  generated: number;
  skipped: number;
  errors: number;
}

export interface OverdueCheckJobData {
  paymentsOverdue: number;
  invoicesOverdue: number;
}

export interface SendRemindersJobData {
  remindersLoggedCount: number;
  notificationsDispatched: number;
  paymentsMarkedOverdue: number;
  invoicesMarkedOverdue: number;
}

export interface MealPromptsJobData {
  tenantsPromptedCount: number;
}

export interface ReleaseWashingMachinesJobData {
  releasedCount: number;
}

export type JobDataMap = {
  'generate-invoices': GenerateInvoicesJobData;
  'overdue-check': OverdueCheckJobData;
  'send-reminders': SendRemindersJobData;
  'meal-prompts': MealPromptsJobData;
  'release-washing-machines': ReleaseWashingMachinesJobData;
};

export interface JobRunOptions {
  windowKey?: string;
  workerId?: string;
  leaseMs?: number;
  retentionMs?: number;
  now?: Date;
}

export interface JobRunResult<T = Record<string, unknown>> {
  jobName: JobName;
  windowKey: string;
  executed: boolean;
  skipped: boolean;
  reason?: 'already_locked' | 'already_completed';
  data?: T;
}

const DEFAULT_LEASE_MS = 5 * 60 * 1000; // 5 minutes
const DEFAULT_RETENTION_MS = 24 * 60 * 60 * 1000; // 24 hours

function defaultWorkerId(): string {
  return `${os.hostname()}:${process.pid}:${crypto.randomUUID().slice(0, 8)}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function buildWindowKey(jobName: JobName, now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = pad2(now.getMonth() + 1);
  const day = pad2(now.getDate());
  const hour = pad2(now.getHours());
  const minute = pad2(now.getMinutes());

  switch (jobName) {
    case 'generate-invoices':
      return `${year}-${month}`;
    case 'overdue-check':
    case 'send-reminders':
      return `${year}-${month}-${day}`;
    case 'meal-prompts':
      return `${year}-${month}-${day}-${hour}`;
    case 'release-washing-machines':
      return `${year}-${month}-${day}T${hour}:${minute}`;
  }
}

function isDuplicateKeyError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  return code === 11000;
}

async function acquireJobLease(
  jobName: JobName,
  windowKey: string,
  lockedBy: string,
  now: Date,
  leaseMs: number,
): Promise<
  | { acquired: true; lock: IJobLockDocument }
  | { acquired: false; reason: 'already_locked' | 'already_completed'; lastResult: unknown }
> {
  const lockedUntil = new Date(now.getTime() + leaseMs);

  try {
    const acquired = await JobLock.findOneAndUpdate(
      {
        jobName,
        windowKey,
        $or: [{ status: 'failed' }, { status: 'running', lockedUntil: { $lte: now } }],
      },
      {
        $set: {
          lockedBy,
          lockedUntil,
          status: 'running',
        },
        $setOnInsert: {
          jobName,
          windowKey,
          lastResult: null,
        },
      },
      {
        upsert: true,
        returnDocument: 'after',
      },
    );

    if (acquired && acquired.lockedBy === lockedBy) {
      return { acquired: true, lock: acquired };
    }
  } catch (err: unknown) {
    if (!isDuplicateKeyError(err)) {
      throw err;
    }
  }

  const existing = await JobLock.findOne({ jobName, windowKey }).lean();
  if (existing?.status === 'completed') {
    return {
      acquired: false,
      reason: 'already_completed',
      lastResult: existing.lastResult ?? null,
    };
  }

  return {
    acquired: false,
    reason: 'already_locked',
    lastResult: existing?.lastResult ?? null,
  };
}

/**
 * Executes an arbitrary job body guarded by an atomic MongoDB lease lock.
 * Exported for unit testing custom handlers as well as powering all five scheduled jobs.
 */
export async function executeWithJobLock<T extends object>(
  jobName: JobName,
  handler: () => Promise<T>,
  options: JobRunOptions = {},
): Promise<JobRunResult<T>> {
  const now = options.now ?? new Date();
  const windowKey = options.windowKey ?? buildWindowKey(jobName, now);
  const workerId = options.workerId ?? defaultWorkerId();
  const leaseMs = options.leaseMs ?? DEFAULT_LEASE_MS;
  const retentionMs = options.retentionMs ?? DEFAULT_RETENTION_MS;

  const lease = await acquireJobLease(jobName, windowKey, workerId, now, leaseMs);
  if (!lease.acquired) {
    logger.info(
      { jobName, windowKey, reason: lease.reason },
      'Skipping scheduled job (lease held or window already completed)',
    );
    return {
      jobName,
      windowKey,
      executed: false,
      skipped: true,
      reason: lease.reason,
      data: (lease.lastResult as T | null) ?? undefined,
    };
  }

  let succeeded = false;
  let resultData: T | undefined;
  let errorMessage: string | undefined;

  try {
    resultData = await handler();
    succeeded = true;
    return {
      jobName,
      windowKey,
      executed: true,
      skipped: false,
      data: resultData,
    };
  } catch (err: unknown) {
    errorMessage = err instanceof Error ? err.message : 'Unknown job error';
    logger.error({ err, jobName, windowKey }, 'Scheduled job execution failed');
    throw err;
  } finally {
    try {
      if (succeeded) {
        await JobLock.findOneAndUpdate(
          { jobName, windowKey, lockedBy: workerId },
          {
            $set: {
              status: 'completed',
              lastResult: resultData ?? null,
              lockedUntil: new Date(Date.now() + retentionMs),
            },
          },
        );
      } else {
        await JobLock.findOneAndUpdate(
          { jobName, windowKey, lockedBy: workerId },
          {
            $set: {
              status: 'failed',
              lastResult: { error: errorMessage ?? 'Job failed' },
              lockedUntil: new Date(),
            },
          },
        );
      }
    } catch (finalizeErr: unknown) {
      logger.error({ err: finalizeErr, jobName, windowKey }, 'Failed to finalize job lock state');
    }
  }
}

// ── Job Implementations ─────────────────────────────────

async function executeGenerateInvoices(): Promise<GenerateInvoicesJobData> {
  const month = getCurrentMonth();
  logger.info({ month }, 'Running job: generate-invoices');
  const result = await generateMonthlyInvoices(month);
  logger.info({ month, ...result }, 'Job generate-invoices complete');
  return result;
}

async function executeOverdueCheck(): Promise<OverdueCheckJobData> {
  const now = new Date();
  logger.info('Running job: overdue-check');

  const [paymentResult, invoiceResult] = await Promise.all([
    Payment.updateMany({ status: 'pending', dueDate: { $lt: now } }, { status: 'overdue' }),
    // Preserve partial status for accounting integrity: only mark 'sent' invoices as overdue
    Invoice.updateMany({ status: 'sent', dueDate: { $lt: now } }, { status: 'overdue' }),
  ]);

  const data: OverdueCheckJobData = {
    paymentsOverdue: paymentResult.modifiedCount,
    invoicesOverdue: invoiceResult.modifiedCount,
  };
  logger.info(data, 'Job overdue-check complete');
  return data;
}

async function executeSendReminders(): Promise<SendRemindersJobData> {
  const month = getCurrentMonth();
  logger.info({ month }, 'Running job: send-reminders');

  const overduePayments = await (Payment.find({
    status: { $in: ['pending', 'overdue'] },
    month,
  })
    .populate({
      path: 'tenantId',
      populate: { path: 'userId', select: 'name phone' },
    })
    .lean() as unknown as Promise<Array<Record<string, unknown>>>);

  logger.info({ count: overduePayments.length, month }, 'Dispatching payment reminders');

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
        body: `You have pending or overdue dues for ${month}. Please settle your payment to avoid late penalties.`,
        type: 'payment_reminder',
        data: { month },
        sendPush: true,
      });
      notificationsDispatched++;
    } catch (err: unknown) {
      logger.error({ err, userId }, 'Failed to dispatch payment reminder notification');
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

  return {
    remindersLoggedCount: overduePayments.length,
    notificationsDispatched,
    paymentsMarkedOverdue: paymentUpdate.modifiedCount,
    invoicesMarkedOverdue: invoiceUpdate.modifiedCount,
  };
}

async function executeMealPrompts(): Promise<MealPromptsJobData> {
  logger.info('Running job: meal-prompts');

  const activeTenants = await (Tenant.find({ isActive: true })
    .populate('userId', 'name')
    .lean() as unknown as Promise<Array<Record<string, unknown>>>);

  logger.info({ count: activeTenants.length }, 'Dispatching meal feedback prompts');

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

async function executeReleaseWashingMachines(): Promise<ReleaseWashingMachinesJobData> {
  const result = await WashingMachine.updateMany(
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

  if (result.modifiedCount > 0) {
    logger.info({ released: result.modifiedCount }, 'Expired washing machine timers released');
  }

  return {
    releasedCount: result.modifiedCount,
  };
}

// ── Public Job Runner Entrypoints ───────────────────────

export function runGenerateInvoicesJob(
  options?: JobRunOptions,
): Promise<JobRunResult<GenerateInvoicesJobData>> {
  return executeWithJobLock('generate-invoices', executeGenerateInvoices, options);
}

export function runOverdueCheckJob(
  options?: JobRunOptions,
): Promise<JobRunResult<OverdueCheckJobData>> {
  return executeWithJobLock('overdue-check', executeOverdueCheck, options);
}

export function runSendRemindersJob(
  options?: JobRunOptions,
): Promise<JobRunResult<SendRemindersJobData>> {
  return executeWithJobLock('send-reminders', executeSendReminders, options);
}

export function runMealPromptsJob(
  options?: JobRunOptions,
): Promise<JobRunResult<MealPromptsJobData>> {
  return executeWithJobLock('meal-prompts', executeMealPrompts, options);
}

export function runReleaseWashingMachinesJob(
  options?: JobRunOptions,
): Promise<JobRunResult<ReleaseWashingMachinesJobData>> {
  return executeWithJobLock('release-washing-machines', executeReleaseWashingMachines, options);
}

export function runJob<K extends JobName>(
  jobName: K,
  options?: JobRunOptions,
): Promise<JobRunResult<JobDataMap[K]>> {
  switch (jobName) {
    case 'generate-invoices':
      return runGenerateInvoicesJob(options) as Promise<JobRunResult<JobDataMap[K]>>;
    case 'overdue-check':
      return runOverdueCheckJob(options) as Promise<JobRunResult<JobDataMap[K]>>;
    case 'send-reminders':
      return runSendRemindersJob(options) as Promise<JobRunResult<JobDataMap[K]>>;
    case 'meal-prompts':
      return runMealPromptsJob(options) as Promise<JobRunResult<JobDataMap[K]>>;
    case 'release-washing-machines':
      return runReleaseWashingMachinesJob(options) as Promise<JobRunResult<JobDataMap[K]>>;
  }
}
