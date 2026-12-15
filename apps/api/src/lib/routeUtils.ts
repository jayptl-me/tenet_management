import type { Context } from 'hono';
import mongoose, { type Model } from 'mongoose';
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

// ── Opt-in Include Parameter Parser ─────────────────────
/** Parse comma-separated `?include=a,b` values into a trimmed set. */
export function parseIncludeParam(c: Context): Set<string> {
  const raw = c.req.query('include');
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean),
  );
}

// ── Grouped Status Counts Helper ────────────────────────
/** Zero-initialized status counts object for empty filter results. */
export function emptyStatusCounts(statuses: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = { all: 0 };
  for (const status of statuses) {
    counts[status] = 0;
  }
  return counts;
}

function toObjectIdIfValid(val: unknown): unknown {
  if (typeof val === 'string' && /^[a-f\d]{24}$/i.test(val)) {
    return new mongoose.Types.ObjectId(val);
  }
  return val;
}

function castFieldValueForAggregate(val: unknown): unknown {
  if (typeof val === 'string') return toObjectIdIfValid(val);
  if (Array.isArray(val)) return val.map(toObjectIdIfValid);
  if (val && typeof val === 'object' && !(val instanceof mongoose.Types.ObjectId)) {
    const out: Record<string, unknown> = {};
    for (const [op, opVal] of Object.entries(val as Record<string, unknown>)) {
      if (op === '$in' || op === '$nin' || op === '$all') {
        out[op] = Array.isArray(opVal) ? opVal.map(toObjectIdIfValid) : opVal;
      } else if (op === '$eq' || op === '$ne') {
        out[op] = toObjectIdIfValid(opVal);
      } else {
        out[op] = opVal;
      }
    }
    return out;
  }
  return val;
}

function castFilterForAggregate(
  // oxlint-disable-next-line typescript/no-explicit-any
  model: Model<any>,
  filter: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(filter)) {
    if ((key === '$or' || key === '$and' || key === '$nor') && Array.isArray(value)) {
      out[key] = value.map((branch) =>
        branch && typeof branch === 'object'
          ? castFilterForAggregate(model, branch as Record<string, unknown>)
          : branch,
      );
      continue;
    }
    const schemaPath = model.schema.path(key) as { instance?: string } | undefined;
    if (schemaPath?.instance === 'ObjectId' || schemaPath?.instance === 'ObjectID') {
      out[key] = castFieldValueForAggregate(value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Computes grouped status counts from a route's existing filter with the
 * status predicate removed, using a single MongoDB aggregation.
 *
 * Casts string ObjectId values according to the Mongoose schema so `$match`
 * matches `Model.find()` / `Model.countDocuments()` identically.
 */
export async function computeStatusCounts(
  // oxlint-disable-next-line typescript/no-explicit-any
  model: Model<any>,
  filter: Record<string, unknown>,
  statuses: readonly string[],
  field = 'status',
  options?: { preserveFieldFilter?: boolean },
): Promise<Record<string, number>> {
  const countFilter: Record<string, unknown> = { ...filter };
  if (!options?.preserveFieldFilter) {
    delete countFilter[field];
  }
  const match = castFilterForAggregate(model, countFilter);

  const pipeline: mongoose.PipelineStage[] = [];
  if (Object.keys(match).length > 0) {
    pipeline.push({ $match: match });
  }
  pipeline.push({ $group: { _id: `$${field}`, count: { $sum: 1 } } });

  const rows = (await model.aggregate(pipeline)) as Array<{ _id: unknown; count?: number }>;
  const counts = emptyStatusCounts(statuses);
  for (const row of rows) {
    const count = row.count ?? 0;
    counts.all = (counts.all ?? 0) + count;
    if (row._id !== null && row._id !== undefined) {
      const key = String(row._id);
      if (key in counts) {
        counts[key] = count;
      }
    }
  }
  return counts;
}
