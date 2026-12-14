import { createHash, timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { env } from '../lib/env.js';
import { generateMonthlyInvoices, getCurrentMonth } from '../services/invoice.service.js';
import { logger } from '../lib/logger.js';
import {
  executeDailyOverdueCheck,
  executeMealFeedbackPrompt,
  executePaymentReminders,
  executeWashingMachineExpiry,
} from '../jobs/job-tasks.js';

const jobs = new Hono();

// Middleware to protect routes with the cron secret
jobs.use('*', async (c, next) => {
  const secret = c.req.header('x-cron-secret');
  const supplied = secret ? createHash('sha256').update(secret).digest() : null;
  const expected = createHash('sha256').update(env.CRON_SECRET).digest();
  if (!supplied || !timingSafeEqual(supplied, expected)) {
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

// POST /jobs/generate-invoices
jobs.post('/generate-invoices', async (c) => {
  const month = getCurrentMonth();
  logger.info({ month }, 'Triggered job: generate-invoices');
  try {
    const result = await generateMonthlyInvoices(month);
    return c.json({
      success: true,
      message: 'Monthly invoice generation complete',
      data: result,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (err: any) {
    logger.error({ err, month }, 'Job generate-invoices failed');
    return c.json(
      {
        success: false,
        error: { code: 'JOB_FAILED', message: err.message || 'Invoice generation failed' },
      },
      500,
    );
  }
});

// POST /jobs/overdue-check
jobs.post('/overdue-check', async (c) => {
  logger.info('Triggered job: overdue-check');
  try {
    const result = await executeDailyOverdueCheck();

    logger.info(result, 'Job overdue-check complete');

    return c.json({
      success: true,
      message: 'Daily overdue check complete',
      data: result,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (err: any) {
    logger.error({ err }, 'Job overdue-check failed');
    return c.json(
      {
        success: false,
        error: { code: 'JOB_FAILED', message: err.message || 'Overdue check failed' },
      },
      500,
    );
  }
});

// POST /jobs/send-reminders
jobs.post('/send-reminders', async (c) => {
  const month = getCurrentMonth();
  logger.info({ month }, 'Triggered job: send-reminders');

  try {
    const result = await executePaymentReminders(month);
    logger.info({ count: result.remindersLoggedCount, month }, 'Payment reminders triggered');

    return c.json({
      success: true,
      message: 'Payment reminders processed',
      data: result,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (err: any) {
    logger.error({ err, month }, 'Job send-reminders failed');
    return c.json(
      {
        success: false,
        error: { code: 'JOB_FAILED', message: err.message || 'Payment reminders job failed' },
      },
      500,
    );
  }
});

// POST /jobs/meal-prompts
jobs.post('/meal-prompts', async (c) => {
  logger.info('Triggered job: meal-prompts');
  try {
    const result = await executeMealFeedbackPrompt();
    logger.info({ count: result.tenantsPromptedCount }, 'Meal feedback prompts triggered');

    return c.json({
      success: true,
      message: 'Meal feedback prompts processed',
      data: result,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (err: any) {
    logger.error({ err }, 'Job meal-prompts failed');
    return c.json(
      {
        success: false,
        error: { code: 'JOB_FAILED', message: err.message || 'Meal prompts job failed' },
      },
      500,
    );
  }
});

// POST /jobs/release-washing-machines
jobs.post('/release-washing-machines', async (c) => {
  logger.info('Triggered job: release-washing-machines');
  try {
    const result = await executeWashingMachineExpiry();

    logger.info({ released: result.releasedCount }, 'Job release-washing-machines complete');

    return c.json({
      success: true,
      message: 'Expired washing machine timers released',
      data: result,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (err: any) {
    logger.error({ err }, 'Job release-washing-machines failed');
    return c.json(
      {
        success: false,
        error: { code: 'JOB_FAILED', message: err.message || 'Washing machine release failed' },
      },
      500,
    );
  }
});

export default jobs;
