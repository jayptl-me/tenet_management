import type { Context } from 'hono';
import { ResourceNotFoundError, ValidationError, ConflictError } from './errors.js';

// ── Pagination Parser ───────────────────────────────────
export function parsePagination(c: Context) {
  const page = Math.max(1, Number(c.req.query('page')) || 1);
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit')) || 20));
  const sort = c.req.query('sort') || 'createdAt';
  const order = c.req.query('order') === 'asc' ? 'asc' : 'desc';

  return { page, limit, sort, order, skip: (page - 1) * limit };
}

// ── Safe ObjectId Parser ────────────────────────────────
export function parseId(id: string): string | null {
  return /^[a-f\d]{24}$/i.test(id) ? id : null;
}

// ── Bounded Batch ObjectId List Parser ──────────────────
export function parseIdList(
  raw: string | undefined,
  max = 100,
): { provided: boolean; ids: string[] } {
  if (raw === undefined) return { provided: false, ids: [] };
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const part of raw.split(',')) {
    const parsed = parseId(part.trim());
    if (parsed && !seen.has(parsed)) {
      seen.add(parsed);
      ids.push(parsed);
      if (ids.length >= max) break;
    }
  }
  return { provided: true, ids };
}

// ── Safe Regex Escaper ──────────────────────────────────
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ── Mongoose 9 Filter Helper ────────────────────────────
/** Cast a plain filter object for use with Mongoose 9 strict-typed queries. */
export function safeFilter<T extends Record<string, unknown>>(filter: T): Record<string, unknown> {
  return filter as Record<string, unknown>;
}

// ── Safe Search Regex Helper ────────────────────────────
export const MAX_SEARCH_LENGTH = 100;

export interface SearchRegexFilter {
  $regex: string;
  $options: 'i';
}

/**
 * Build a case-insensitive MongoDB `$regex` filter from raw user search input.
 * Trims surrounding whitespace, caps length to `maxLength` before escaping so
 * escape sequences are never split, and returns `null` for empty/blank input.
 */
export function buildSearchRegex(
  raw: string | undefined | null,
  maxLength = MAX_SEARCH_LENGTH,
): SearchRegexFilter | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const capped = trimmed.slice(0, Math.max(0, maxLength));
  if (!capped) return null;
  return { $regex: escapeRegex(capped), $options: 'i' };
}

// ── Error Helpers (use new error classes for better UX) ─
export function notFound(c: Context, resource: string) {
  throw new ResourceNotFoundError(resource);
}

export function badRequest(c: Context, message: string, _code = 'BAD_REQUEST') {
  throw new ValidationError(message);
}

export function conflict(c: Context, message: string, _code = 'CONFLICT') {
  throw new ConflictError(message);
}
