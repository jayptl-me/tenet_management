import { startOfTodayInTZ } from '../lib/dates.js';
import { createHash, timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { env } from '../lib/env.js';
import { generateMonthlyInvoices, getCurrentMonth } from '../services/invoice.service.js';
import { createNotification } from '../services/notification.service.js';
import { Payment } from '../models/payment.js';
import { Invoice } from '../models/invoice.js';
import { Tenant } from '../models/tenant.js';
import { WashingMachine } from '../models/washingMachine.js';
import { logger } from '../lib/logger.js';
import { formatHumanMonth } from '../lib/presentation.js';
import { withJobLease } from '../lib/jobLease.js';
import { dispatchPendingWebhooks } from '../services/webhook.service.js';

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

// ── Overdue notifications ────────────────────────────────
// The daily cron tells every tenant whose invoice it moved to overdue. The
// cron-secret routes do the same bulk write, so they have to say the same
// thing: a tenant who is moved to overdue has to hear it. The rows are
// captured BEFORE the bulk write, so a notification always names an invoice
// the write really moved, and the recipient is the tenant's own user,
// resolved from the tenant record. Every send has its own try/catch: a
// failed push never undoes the overdue write.

/**
 * Tells the tenants of the invoices that just went overdue.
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
  const now = new Date();
  const overdueCutoff = startOfTodayInTZ(now);
  logger.info('Triggered job: overdue-check');
  try {
    // The invoices the write below is about to move: captured before the
    // write, so the notification always names an invoice that really went
    // overdue.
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
      // Preserve partial status for accounting integrity: only mark 'sent' invoices as overdue
      Invoice.updateMany(
        { status: 'sent', dueDate: { $lt: overdueCutoff } },
        { status: 'overdue' },
      ),
    ]);

    // The same bulk write the daily cron does, said out loud: every tenant
    // it moved to overdue is told.
    await notifyOverdueInvoices(invoicesGoingOverdue);

    logger.info(
      {
        paymentsOverdue: paymentResult.modifiedCount,
        invoicesOverdue: invoiceResult.modifiedCount,
        invoicesNotified: invoicesGoingOverdue.length,
      },
      'Job overdue-check complete',
    );

    return c.json({
      success: true,
      message: 'Daily overdue check complete',
      data: {
        paymentsOverdue: paymentResult.modifiedCount,
        invoicesOverdue: invoiceResult.modifiedCount,
        invoicesNotified: invoicesGoingOverdue.length,
      },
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
    const overduePayments = await (Payment.find({
      status: { $in: ['pending', 'overdue'] },
      month,
    })
      .populate({
        path: 'tenantId',
        populate: { path: 'userId', select: 'name phone' },
      })
      .lean() as unknown as Array<Record<string, unknown>>);

    logger.info({ count: overduePayments.length, month }, 'Payment reminders triggered');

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

    // Perform the due date update
    const now = new Date();
    const overdueCutoff = startOfTodayInTZ(now);
    // The invoices the write below is about to move: captured before the
    // write, so the notification always names an invoice that really went
    // overdue.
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

    // The reminder above is generic. The tenant whose invoice actually went
    // overdue is told which invoice it was, the same way the daily cron
    // tells them.
    await notifyOverdueInvoices(invoicesGoingOverdue);

    return c.json({
      success: true,
      message: 'Payment reminders processed',
      data: {
        remindersLoggedCount: overduePayments.length,
        notificationsDispatched,
        paymentsMarkedOverdue: paymentUpdate.modifiedCount,
        invoicesMarkedOverdue: invoiceUpdate.modifiedCount,
        invoicesNotified: invoicesGoingOverdue.length,
      },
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
    const activeTenants = await (Tenant.find({ isActive: true })
      .populate('userId', 'name')
      .lean() as unknown as Array<Record<string, unknown>>);

    logger.info({ count: activeTenants.length }, 'Meal feedback prompts triggered');

    if (activeTenants.length > 0) {
      await createNotification({
        targetType: 'all',
        title: 'Meal Feedback Prompt',
        body: 'How was your recent meal? Please share your rating and feedback in the meal menu.',
        type: 'meal_feedback',
        sendPush: true,
      });
    }

    return c.json({
      success: true,
      message: 'Meal feedback prompts processed',
      data: {
        tenantsPromptedCount: activeTenants.length,
      },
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

    logger.info({ released: result.modifiedCount }, 'Job release-washing-machines complete');

    return c.json({
      success: true,
      message: 'Expired washing machine timers released',
      data: {
        releasedCount: result.modifiedCount,
      },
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

// POST /jobs/dispatch-webhooks
jobs.post('/dispatch-webhooks', async (c) => {
  logger.info('Triggered job: dispatch-webhooks');
  try {
    const now = new Date();
    const windowKey = c.req.query('windowKey') ?? now.toISOString().slice(0, 16);
    const bypassLease = c.req.query('force') === 'true';

    if (bypassLease) {
      const summary = await dispatchPendingWebhooks({ now });
      return c.json({
        success: true,
        message: 'Webhook dispatch complete',
        data: { executed: true, ...summary },
      });
    }

    const outcome = await withJobLease(
      {
        jobName: 'webhook-dispatch',
        windowKey,
        leaseDurationMs: 50 * 1000,
        completedRetentionMs: 60 * 1000,
        now,
      },
      async () => dispatchPendingWebhooks({ now }),
    );

    if (!outcome.executed) {
      return c.json({
        success: true,
        message: 'Webhook dispatch skipped — lease already held for this window',
        data: { executed: false, processed: 0, delivered: 0, retried: 0, deadLettered: 0 },
      });
    }

    return c.json({
      success: true,
      message: 'Webhook dispatch complete',
      data: { executed: true, ...outcome.result },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (err: any) {
    logger.error({ err }, 'Job dispatch-webhooks failed');
    return c.json(
      {
        success: false,
        error: { code: 'JOB_FAILED', message: err.message || 'Webhook dispatch failed' },
      },
      500,
    );
  }
});

export default jobs;
