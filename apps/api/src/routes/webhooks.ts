import { randomUUID } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import mongoose from 'mongoose';
import { SSE_EVENT_TYPES, WEBHOOK_DELIVERY_STATUSES } from '@pg/types';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { WebhookSubscription } from '../models/webhookSubscription.js';
import { WebhookDelivery } from '../models/webhookDelivery.js';
import { validateWebhookUrl, type DnsLookupFn } from '../lib/ssrfGuard.js';
import {
  deliverWebhookItem,
  generateWebhookSecret,
  type WebhookFetchFn,
} from '../services/webhook.service.js';
import { badRequest, notFound, parseId, parsePagination, safeFilter } from '../lib/routeUtils.js';
import { writeAuditLog } from '../lib/write-audit-log.js';

export interface WebhooksRouterOptions {
  /** Optional custom DNS resolver (for deterministic tests). */
  dnsLookup?: DnsLookupFn;
  /** Optional custom fetch implementation (for deterministic tests). */
  fetchFn?: WebhookFetchFn;
  /** Optional production SSRF override (for deterministic tests). */
  isProduction?: boolean;
}

const eventEnum = z.enum(SSE_EVENT_TYPES);

const createWebhookSchema = z.strictObject({
  name: z.string().trim().min(1, 'Name is required').max(120, 'Name cannot exceed 120 characters'),
  description: z.string().trim().max(500).optional(),
  url: z.url('Webhook URL must be a valid URL').max(2048, 'Webhook URL is too long'),
  events: z.array(eventEnum).min(1, 'At least one event is required'),
  isActive: z.boolean().optional().default(true),
});

const updateWebhookSchema = z.strictObject({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  url: z.url('Webhook URL must be a valid URL').max(2048).optional(),
  events: z.array(eventEnum).min(1).optional(),
  isActive: z.boolean().optional(),
});

export function createWebhooksRouter(options: WebhooksRouterOptions = {}): Hono {
  const router = new Hono();

  router.use('*', authGuard, adminOnly);

  // ── POST /api/v1/webhooks ────────────────────────────────
  // Registers a new webhook subscription with SSRF validation and per-subscription secret.
  router.post('/', zValidator('json', createWebhookSchema), async (c) => {
    const body = c.req.valid('json');
    const adminId = c.get('user').sub;

    const urlCheck = await validateWebhookUrl(body.url, {
      isProduction: options.isProduction,
      dnsLookup: options.dnsLookup,
    });
    if (!urlCheck.ok) {
      return c.json(
        {
          success: false,
          error: {
            code: 'BAD_REQUEST',
            message: urlCheck.reason,
          },
        },
        400,
      );
    }

    const secret = generateWebhookSecret();
    const uniqueEvents = [...new Set(body.events)];

    const doc = await WebhookSubscription.create({
      name: body.name,
      description: body.description,
      url: urlCheck.url,
      events: uniqueEvents,
      secret,
      isActive: body.isActive,
      createdBy: new mongoose.Types.ObjectId(adminId),
    });

    await writeAuditLog({
      userId: adminId,
      action: 'create',
      resource: 'webhook_subscription',
      resourceId: doc.id,
      details: {
        name: doc.name,
        url: doc.url,
        events: doc.events,
        isActive: doc.isActive,
      },
      ip: c.req.header('x-forwarded-for') || c.req.header('cf-connecting-ip'),
      userAgent: c.req.header('user-agent'),
    });

    return c.json(
      {
        success: true,
        data: {
          ...doc.toJSON(),
          secret,
        },
      },
      201,
    );
  });

  // ── GET /api/v1/webhooks ─────────────────────────────────
  router.get('/', async (c) => {
    const { page, limit, skip } = parsePagination(c);
    const includeArchived = c.req.query('includeArchived') === 'true';

    const filter: Record<string, unknown> = includeArchived ? {} : { archivedAt: null };

    const [docs, total] = await Promise.all([
      WebhookSubscription.find(safeFilter(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
      WebhookSubscription.countDocuments(safeFilter(filter)),
    ]);

    return c.json({
      success: true,
      data: docs.map((d) => d.toJSON()),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  });

  // ── POST /api/v1/webhooks/deliveries/:deliveryId/replay ──
  // Static prefix route registered before /:id
  async function handleReplayDelivery(c: Context, expectedSubscriptionId?: string) {
    const deliveryId = parseId(c.req.param('deliveryId') ?? '');
    if (!deliveryId) return badRequest(c, 'Invalid delivery ID');

    const delivery = await WebhookDelivery.findById(deliveryId);
    if (!delivery) return notFound(c, 'Webhook delivery');

    if (expectedSubscriptionId && String(delivery.subscriptionId) !== expectedSubscriptionId) {
      return notFound(c, 'Webhook delivery');
    }

    const subscription = await WebhookSubscription.findById(delivery.subscriptionId).lean();
    if (!subscription || subscription.archivedAt) {
      return badRequest(
        c,
        'Cannot replay delivery for an archived webhook subscription',
        'SUBSCRIPTION_ARCHIVED',
      );
    }

    const now = new Date();
    delivery.status = 'pending';
    delivery.attempts = 0;
    delivery.nextAttemptAt = now;
    delivery.lastError = null;
    await delivery.save();

    const immediate = c.req.query('immediate') === 'true';
    if (immediate) {
      await deliverWebhookItem(delivery, {
        fetchFn: options.fetchFn,
        dnsLookup: options.dnsLookup,
        isProduction: options.isProduction,
      });
      const refreshed = await WebhookDelivery.findById(delivery._id);
      return c.json({
        success: true,
        data: refreshed ? refreshed.toJSON() : delivery.toJSON(),
        message: 'Webhook delivery replayed',
      });
    }

    return c.json({
      success: true,
      data: delivery.toJSON(),
      message: 'Webhook delivery queued for replay',
    });
  }

  router.post('/deliveries/:deliveryId/replay', (c) => handleReplayDelivery(c));

  // ── GET /api/v1/webhooks/:id ─────────────────────────────
  router.get('/:id', async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid webhook subscription ID');

    const doc = await WebhookSubscription.findById(id);
    if (!doc) return notFound(c, 'Webhook subscription');

    return c.json({
      success: true,
      data: doc.toJSON(),
    });
  });

  // ── PATCH / PUT /api/v1/webhooks/:id ─────────────────────
  async function handleUpdate(c: Context) {
    const id = parseId(c.req.param('id') ?? '');
    if (!id) return badRequest(c, 'Invalid webhook subscription ID');

    const body = c.req.valid('json' as never) as z.infer<typeof updateWebhookSchema>;
    const adminId = c.get('user').sub;

    const existing = await WebhookSubscription.findById(id);
    if (!existing) return notFound(c, 'Webhook subscription');
    if (existing.archivedAt) {
      return badRequest(c, 'Cannot update an archived webhook subscription', 'ALREADY_ARCHIVED');
    }

    if (body.url !== undefined) {
      const urlCheck = await validateWebhookUrl(body.url, {
        isProduction: options.isProduction,
        dnsLookup: options.dnsLookup,
      });
      if (!urlCheck.ok) {
        return c.json(
          {
            success: false,
            error: {
              code: 'BAD_REQUEST',
              message: urlCheck.reason,
            },
          },
          400,
        );
      }
      existing.url = urlCheck.url;
    }

    if (body.name !== undefined) existing.name = body.name;
    if (body.description !== undefined) existing.description = body.description;
    if (body.events !== undefined) existing.events = [...new Set(body.events)];
    if (body.isActive !== undefined) existing.isActive = body.isActive;

    await existing.save();

    await writeAuditLog({
      userId: adminId,
      action: 'update',
      resource: 'webhook_subscription',
      resourceId: existing.id,
      details: {
        name: existing.name,
        url: existing.url,
        events: existing.events,
        isActive: existing.isActive,
      },
      ip: c.req.header('x-forwarded-for') || c.req.header('cf-connecting-ip'),
      userAgent: c.req.header('user-agent'),
    });

    return c.json({
      success: true,
      data: existing.toJSON(),
    });
  }

  router.patch('/:id', zValidator('json', updateWebhookSchema), handleUpdate);
  router.put('/:id', zValidator('json', updateWebhookSchema), handleUpdate);

  // ── POST /api/v1/webhooks/:id/rotate-secret ──────────────
  router.post('/:id/rotate-secret', async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid webhook subscription ID');

    const adminId = c.get('user').sub;
    const existing = await WebhookSubscription.findById(id).select('+secret');
    if (!existing) return notFound(c, 'Webhook subscription');
    if (existing.archivedAt) {
      return badRequest(c, 'Cannot rotate secret for an archived webhook subscription');
    }

    const secret = generateWebhookSecret();
    existing.secret = secret;
    await existing.save();

    await writeAuditLog({
      userId: adminId,
      action: 'update',
      resource: 'webhook_subscription',
      resourceId: existing.id,
      details: { secretRotated: true },
      ip: c.req.header('x-forwarded-for') || c.req.header('cf-connecting-ip'),
      userAgent: c.req.header('user-agent'),
    });

    return c.json({
      success: true,
      data: {
        ...existing.toJSON(),
        secret,
      },
    });
  });

  // ── POST /api/v1/webhooks/:id/test ───────────────────────
  // Creates a test delivery record and attempts immediate signed dispatch.
  router.post('/:id/test', async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid webhook subscription ID');

    const existing = await WebhookSubscription.findById(id);
    if (!existing) return notFound(c, 'Webhook subscription');
    if (existing.archivedAt) {
      return badRequest(c, 'Cannot test an archived webhook subscription');
    }

    const now = new Date();
    const event = existing.events[0] ?? 'service_update';
    const delivery = await WebhookDelivery.create({
      subscriptionId: existing._id,
      event,
      eventId: randomUUID(),
      payload: {
        event,
        timestamp: now.toISOString(),
        data: { test: true, subscriptionId: existing.id, message: 'Test webhook delivery' },
      },
      status: 'processing',
      attempts: 0,
      maxAttempts: 1,
      nextAttemptAt: now,
      lastAttemptAt: now,
      isTest: true,
    });

    await deliverWebhookItem(delivery, {
      fetchFn: options.fetchFn,
      dnsLookup: options.dnsLookup,
      isProduction: options.isProduction,
    });

    const refreshed = await WebhookDelivery.findById(delivery._id);
    return c.json({
      success: true,
      data: refreshed ? refreshed.toJSON() : delivery.toJSON(),
    });
  });

  // ── GET /api/v1/webhooks/:id/deliveries ──────────────────
  router.get('/:id/deliveries', async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid webhook subscription ID');

    const exists = await WebhookSubscription.exists({ _id: id });
    if (!exists) return notFound(c, 'Webhook subscription');

    const { page, limit, skip } = parsePagination(c);
    const statusParam = c.req.query('status');
    const filter: Record<string, unknown> = { subscriptionId: new mongoose.Types.ObjectId(id) };

    if (statusParam) {
      if (!(WEBHOOK_DELIVERY_STATUSES as readonly string[]).includes(statusParam)) {
        return badRequest(c, `Invalid delivery status filter: ${statusParam}`);
      }
      filter.status = statusParam;
    }

    const [docs, total] = await Promise.all([
      WebhookDelivery.find(safeFilter(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
      WebhookDelivery.countDocuments(safeFilter(filter)),
    ]);

    return c.json({
      success: true,
      data: docs.map((d) => d.toJSON()),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  });

  // ── POST /api/v1/webhooks/:id/deliveries/:deliveryId/replay ──
  router.post('/:id/deliveries/:deliveryId/replay', async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid webhook subscription ID');
    return handleReplayDelivery(c, id);
  });

  // ── POST /api/v1/webhooks/:id/archive & DELETE /:id ──────
  async function handleSoftArchive(c: Context) {
    const id = parseId(c.req.param('id') ?? '');
    if (!id) return badRequest(c, 'Invalid webhook subscription ID');

    const adminId = c.get('user').sub;
    const existing = await WebhookSubscription.findById(id);
    if (!existing) return notFound(c, 'Webhook subscription');

    if (!existing.archivedAt) {
      existing.archivedAt = new Date();
      existing.archivedBy = new mongoose.Types.ObjectId(adminId);
      existing.isActive = false;
      await existing.save();

      await writeAuditLog({
        userId: adminId,
        action: 'archive',
        resource: 'webhook_subscription',
        resourceId: existing.id,
        details: {
          name: existing.name,
          url: existing.url,
          archivedAt: existing.archivedAt.toISOString(),
        },
        ip: c.req.header('x-forwarded-for') || c.req.header('cf-connecting-ip'),
        userAgent: c.req.header('user-agent'),
      });
    }

    return c.json({
      success: true,
      data: existing.toJSON(),
      message: 'Webhook subscription archived',
    });
  }

  router.post('/:id/archive', handleSoftArchive);
  router.delete('/:id', handleSoftArchive);

  return router;
}

export default createWebhooksRouter();
