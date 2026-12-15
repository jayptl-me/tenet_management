import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Context } from 'hono';
import type { ApiKeyScope } from '@pg/types';
import { ApiKey } from '../models/apiKey.js';
import { logger } from './logger.js';

export const API_KEY_PREFIX_TAG = 'tnt_sk_';
export const DEFAULT_API_KEY_RATE_LIMIT = 120;

export interface ApiKeyContext {
  id: string;
  name: string;
  prefix: string;
  scopes: ApiKeyScope[];
  createdBy: string;
  rateLimitPerMinute: number;
}

export interface GeneratedApiKey {
  rawKey: string;
  prefix: string;
  keyHash: string;
}

/**
 * Generates a high-entropy scoped API key, its non-secret display prefix,
 * and the SHA-256 hex digest stored in MongoDB.
 */
export function generateApiKey(): GeneratedApiKey {
  const randomPart = randomBytes(24).toString('hex');
  const rawKey = `${API_KEY_PREFIX_TAG}${randomPart}`;
  const prefix = rawKey.slice(0, API_KEY_PREFIX_TAG.length + 8);
  const keyHash = hashApiKey(rawKey);
  return { rawKey, prefix, keyHash };
}

export function hashApiKey(rawKey: string): string {
  return createHash('sha256').update(rawKey).digest('hex');
}

/**
 * Extracts a raw API key from either `X-API-Key` or `Authorization: ApiKey <key>`.
 */
export function extractApiKey(c: Context): string | null {
  const xApiKey = c.req.header('X-API-Key')?.trim();
  if (xApiKey) {
    return xApiKey;
  }

  const authHeader = c.req.header('Authorization');
  if (authHeader && /^ApiKey\s+/i.test(authHeader)) {
    const key = authHeader.replace(/^ApiKey\s+/i, '').trim();
    if (key.length > 0) {
      return key;
    }
  }

  return null;
}

export type VerifyApiKeyResult =
  { ok: true; apiKey: ApiKeyContext } | { ok: false; code: 'UNAUTHORIZED'; message: string };

/**
 * Verifies a raw API key against MongoDB using SHA-256 + timingSafeEqual.
 * Rejects unknown, soft-revoked (`revokedAt != null`), or expired keys.
 */
export async function verifyApiKey(rawKey: string): Promise<VerifyApiKeyResult> {
  if (!rawKey || rawKey.length < 16) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'Invalid API key.' };
  }

  const suppliedHash = hashApiKey(rawKey);
  const doc = await ApiKey.findOne({ keyHash: suppliedHash }).select('+keyHash').lean();

  if (!doc || !doc.keyHash) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'Invalid API key.' };
  }

  const suppliedBuf = Buffer.from(suppliedHash, 'hex');
  const storedBuf = Buffer.from(doc.keyHash, 'hex');
  if (suppliedBuf.length !== storedBuf.length || !timingSafeEqual(suppliedBuf, storedBuf)) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'Invalid API key.' };
  }

  if (doc.revokedAt) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'API key has been revoked.' };
  }

  if (doc.expiresAt && doc.expiresAt.getTime() <= Date.now()) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'API key has expired.' };
  }

  // Record lastUsedAt asynchronously so concurrent requests never contend on writes.
  void ApiKey.updateOne({ _id: doc._id }, { $set: { lastUsedAt: new Date() } }).catch((err) => {
    logger.warn({ err, apiKeyId: String(doc._id) }, 'Failed to update API key lastUsedAt');
  });

  return {
    ok: true,
    apiKey: {
      id: String(doc._id),
      name: doc.name,
      prefix: doc.prefix,
      scopes: doc.scopes,
      createdBy: String(doc.createdBy),
      rateLimitPerMinute: doc.rateLimitPerMinute ?? DEFAULT_API_KEY_RATE_LIMIT,
    },
  };
}
