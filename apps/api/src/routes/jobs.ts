import { Hono } from 'hono';
import { env } from '../lib/env.js';
import { logger } from '../lib/logger.js';
import {
  runGenerateInvoicesJob,
  runMealPromptsJob,
  runOverdueCheckJob,
  runReleaseWashingMachinesJob,
  runSendRemindersJob,
  type JobRunResult,
} from '../services/job-runner.service.js';

const jobs = new Hono();

// Middleware to protect routes with the cron secret
jobs.use('*', async (c, next) => {
  const secret = c.req.header('x-cron-secret');
  if (!secret || secret !== env.CRON_SECRET) {
    return c.json(
      {
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Invalid or missing cron secret' },
      },
      401,
    );
  }
  await next();
});

function formatJobResponse<T>(
  result: JobRunResult<T>,
  completedMessage: string,
): {
  success: true;
  message: string;
  skipped?: boolean;
  reason?: 'already_locked' | 'already_completed';
  windowKey?: string;
  data: T | null;
} {
  if (result.skipped) {
    return {
      success: true,
      skipped: true,
      reason: result.reason,
      windowKey: result.windowKey,
      message:
        result.reason === 'already_completed'
          ? `Job ${result.jobName} already completed for window ${result.windowKey}`
          : `Job ${result.jobName} is currently locked for window ${result.windowKey}`,
      data: result.data ?? null,
    };
  }
  return {
    success: true,
    message: completedMessage,
    data: result.data ?? null,
  };
}

// POST /jobs/generate-invoices
jobs.post('/generate-invoices', async (c) => {
  logger.info('Triggered job: generate-invoices');
  try {
    const result = await runGenerateInvoicesJob();
    return c.json(formatJobResponse(result, 'Monthly invoice generation complete'));
  } catch (err: unknown) {
    logger.error({ err }, 'Job generate-invoices failed');
    const message = err instanceof Error ? err.message : 'Invoice generation failed';
    return c.json(
      {
        success: false,
        error: { code: 'JOB_FAILED', message },
      },
      500,
    );
  }
});

// POST /jobs/overdue-check
jobs.post('/overdue-check', async (c) => {
  logger.info('Triggered job: overdue-check');
  try {
    const result = await runOverdueCheckJob();
    return c.json(formatJobResponse(result, 'Daily overdue check complete'));
  } catch (err: unknown) {
    logger.error({ err }, 'Job overdue-check failed');
    const message = err instanceof Error ? err.message : 'Overdue check failed';
    return c.json(
      {
        success: false,
        error: { code: 'JOB_FAILED', message },
      },
      500,
    );
  }
});

// POST /jobs/send-reminders
jobs.post('/send-reminders', async (c) => {
  logger.info('Triggered job: send-reminders');
  try {
    const result = await runSendRemindersJob();
    return c.json(formatJobResponse(result, 'Payment reminders processed'));
  } catch (err: unknown) {
    logger.error({ err }, 'Job send-reminders failed');
    const message = err instanceof Error ? err.message : 'Payment reminders job failed';
    return c.json(
      {
        success: false,
        error: { code: 'JOB_FAILED', message },
      },
      500,
    );
  }
});

// POST /jobs/meal-prompts
jobs.post('/meal-prompts', async (c) => {
  logger.info('Triggered job: meal-prompts');
  try {
    const result = await runMealPromptsJob();
    return c.json(formatJobResponse(result, 'Meal feedback prompts processed'));
  } catch (err: unknown) {
    logger.error({ err }, 'Job meal-prompts failed');
    const message = err instanceof Error ? err.message : 'Meal prompts job failed';
    return c.json(
      {
        success: false,
        error: { code: 'JOB_FAILED', message },
      },
      500,
    );
  }
});

// POST /jobs/release-washing-machines
jobs.post('/release-washing-machines', async (c) => {
  logger.info('Triggered job: release-washing-machines');
  try {
    const result = await runReleaseWashingMachinesJob();
    return c.json(formatJobResponse(result, 'Expired washing machine timers released'));
  } catch (err: unknown) {
    logger.error({ err }, 'Job release-washing-machines failed');
    const message = err instanceof Error ? err.message : 'Washing machine release failed';
    return c.json(
      {
        success: false,
        error: { code: 'JOB_FAILED', message },
      },
      500,
    );
  }
});

export default jobs;
