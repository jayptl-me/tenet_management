import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import mongoose from 'mongoose';
import { API_KEY_SCOPES } from '@pg/types';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { ApiKey } from '../models/apiKey.js';
import { DEFAULT_API_KEY_RATE_LIMIT, generateApiKey } from '../lib/apiKeyAuth.js';
import { badRequest, notFound, parseId, parsePagination, safeFilter } from '../lib/routeUtils.js';
import { writeAuditLog } from '../lib/write-audit-log.js';

const apiKeys = new Hono();

apiKeys.use('*', authGuard, adminOnly);

const scopeEnum = z.enum(API_KEY_SCOPES);

const createApiKeySchema = z.strictObject({
  name: z.string().trim().min(1, 'Name is required').max(120, 'Name cannot exceed 120 characters'),
  description: z.string().trim().max(500).optional(),
  scopes: z.array(scopeEnum).min(1, 'At least one scope is required'),
  expiresAt: z.iso.datetime().optional(),
  rateLimitPerMinute: z.number().int().min(1).max(10000).optional(),
});

// ── POST /api/v1/api-keys ────────────────────────────────
// Creates a scoped API key and returns the raw secret exactly once.
apiKeys.post('/', zValidator('json', createApiKeySchema), async (c) => {
  const body = c.req.valid('json');
  const adminId = c.get('user').sub;

  let expiresAt: Date | null = null;
  if (body.expiresAt) {
    expiresAt = new Date(body.expiresAt);
    if (expiresAt.getTime() <= Date.now()) {
      return badRequest(c, 'expiresAt must be in the future', 'INVALID_EXPIRY');
    }
  }

  const uniqueScopes = [...new Set(body.scopes)];
  const { rawKey, prefix, keyHash } = generateApiKey();

  const doc = await ApiKey.create({
    name: body.name,
    description: body.description,
    prefix,
    keyHash,
    scopes: uniqueScopes,
    createdBy: new mongoose.Types.ObjectId(adminId),
    rateLimitPerMinute: body.rateLimitPerMinute ?? DEFAULT_API_KEY_RATE_LIMIT,
    expiresAt,
  });

  await writeAuditLog({
    userId: adminId,
    action: 'create',
    resource: 'api_key',
    resourceId: doc.id,
    details: {
      name: doc.name,
      prefix: doc.prefix,
      scopes: doc.scopes,
      rateLimitPerMinute: doc.rateLimitPerMinute,
    },
    ip: c.req.header('x-forwarded-for') || c.req.header('cf-connecting-ip'),
    userAgent: c.req.header('user-agent'),
  });

  return c.json(
    {
      success: true,
      data: {
        ...doc.toJSON(),
        secret: rawKey,
      },
    },
    201,
  );
});

// ── GET /api/v1/api-keys ─────────────────────────────────
// Lists API keys (metadata only — never returns secrets or hashes).
apiKeys.get('/', async (c) => {
  const { page, limit, skip } = parsePagination(c);
  const includeRevoked = c.req.query('includeRevoked') === 'true';

  const filter: Record<string, unknown> = includeRevoked ? {} : { revokedAt: null };

  const [docs, total] = await Promise.all([
    ApiKey.find(safeFilter(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
    ApiKey.countDocuments(safeFilter(filter)),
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

// ── GET /api/v1/api-keys/:id ─────────────────────────────
apiKeys.get('/:id', async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid API key ID');

  const doc = await ApiKey.findById(id);
  if (!doc) return notFound(c, 'API key');

  return c.json({
    success: true,
    data: doc.toJSON(),
  });
});

// ── POST /api/v1/api-keys/:id/rotate ─────────────────────
// Soft-revokes the existing key and issues a replacement key with the same scopes.
apiKeys.post('/:id/rotate', async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid API key ID');

  const adminId = c.get('user').sub;
  const existing = await ApiKey.findById(id);
  if (!existing) return notFound(c, 'API key');

  if (existing.revokedAt) {
    return badRequest(c, 'Cannot rotate an already revoked API key', 'ALREADY_REVOKED');
  }

  const now = new Date();
  existing.revokedAt = now;
  existing.revokedBy = new mongoose.Types.ObjectId(adminId);
  await existing.save();

  const { rawKey, prefix, keyHash } = generateApiKey();
  const replacement = await ApiKey.create({
    name: existing.name,
    description: existing.description,
    prefix,
    keyHash,
    scopes: existing.scopes,
    createdBy: new mongoose.Types.ObjectId(adminId),
    rateLimitPerMinute: existing.rateLimitPerMinute,
    expiresAt: existing.expiresAt ?? null,
    rotatedFromId: existing._id,
  });

  await writeAuditLog({
    userId: adminId,
    action: 'update',
    resource: 'api_key',
    resourceId: replacement.id,
    details: {
      rotatedFromId: existing.id,
      previousPrefix: existing.prefix,
      newPrefix: replacement.prefix,
      scopes: replacement.scopes,
    },
    ip: c.req.header('x-forwarded-for') || c.req.header('cf-connecting-ip'),
    userAgent: c.req.header('user-agent'),
  });

  return c.json(
    {
      success: true,
      data: {
        ...replacement.toJSON(),
        secret: rawKey,
        revokedKeyId: existing.id,
      },
    },
    201,
  );
});

async function handleSoftRevoke(c: Context) {
  const id = parseId(c.req.param('id') ?? '');
  if (!id) return badRequest(c, 'Invalid API key ID');

  const adminId = c.get('user').sub;
  const existing = await ApiKey.findById(id);
  if (!existing) return notFound(c, 'API key');

  if (!existing.revokedAt) {
    existing.revokedAt = new Date();
    existing.revokedBy = new mongoose.Types.ObjectId(adminId);
    await existing.save();

    await writeAuditLog({
      userId: adminId,
      action: 'archive',
      resource: 'api_key',
      resourceId: existing.id,
      details: {
        name: existing.name,
        prefix: existing.prefix,
        revokedAt: existing.revokedAt.toISOString(),
      },
      ip: c.req.header('x-forwarded-for') || c.req.header('cf-connecting-ip'),
      userAgent: c.req.header('user-agent'),
    });
  }

  return c.json({
    success: true,
    data: existing.toJSON(),
    message: 'API key revoked',
  });
}

// ── POST /api/v1/api-keys/:id/revoke ─────────────────────
apiKeys.post('/:id/revoke', handleSoftRevoke);

// ── DELETE /api/v1/api-keys/:id (soft-revoke alias) ──────
apiKeys.delete('/:id', handleSoftRevoke);

export default apiKeys;
