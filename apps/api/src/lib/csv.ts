/**
 * Server-side RFC-4180 CSV serialization with CWE-1236 formula-injection
 * neutralization and recursive sensitive-field stripping.
 */

const SENSITIVE_PATTERNS = [
  'passwordhash',
  'password',
  'token',
  'secret',
  '__v',
  'ntfytopic',
  'temppassword',
  'passwordresettoken',
  'passwordresetexpires',
  'refreshtoken',
  'salt',
] as const;

/**
 * Returns true if a property key matches a sensitive credential or internal
 * pattern that must never be exported to CSV.
 */
export function isSensitiveKey(key: string): boolean {
  if (key === '__v') return true;
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  return SENSITIVE_PATTERNS.some((pat) => normalized.includes(pat));
}

/**
 * RFC-4180 CSV cell serializer with formula-injection protection (CWE-1236).
 * Neutralizes cells beginning with =, +, -, @, tab, or CR by prefixing a
 * single quote before quoting and escaping embedded double quotes.
 */
export function sanitizeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '""';
  let str: string;
  if (val instanceof Date) {
    str = val.toISOString();
  } else if (typeof val === 'object') {
    const maybeOid = val as { _bsontype?: string; toHexString?: () => string };
    if (maybeOid._bsontype === 'ObjectId' && typeof maybeOid.toHexString === 'function') {
      str = maybeOid.toHexString();
    } else {
      str = JSON.stringify(val);
    }
  } else {
    str = String(val);
  }

  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Formats an array of values as a single RFC-4180 CSV line terminated with CRLF.
 */
export function formatCsvRow(values: readonly unknown[]): string {
  return `${values.map(sanitizeCsvCell).join(',')}\r\n`;
}

/**
 * Formats a header row with RFC-4180 quoting, CWE-1236 formula-injection
 * neutralization, and CRLF terminator.
 */
export function formatCsvHeader(headers: readonly string[]): string {
  return `${headers.map(sanitizeCsvCell).join(',')}\r\n`;
}

function isObjectIdLike(val: unknown): val is { toHexString: () => string } {
  if (!val || typeof val !== 'object') return false;
  const candidate = val as { _bsontype?: string; toHexString?: unknown };
  return (
    (candidate._bsontype === 'ObjectId' || candidate._bsontype === 'ObjectID') &&
    typeof candidate.toHexString === 'function'
  );
}

/**
 * Recursively strips sensitive keys from an arbitrary nested value (for
 * array, Map, and JSON serialization inside exports). Guards against circular
 * references with a WeakSet and fails closed past depth 5.
 */
export function stripSensitiveDeep(
  value: unknown,
  depth = 0,
  seen: WeakSet<object> = new WeakSet(),
): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (isObjectIdLike(value)) return value.toHexString();
  if (typeof value !== 'object') return value;

  if (seen.has(value)) return '[Circular]';
  if (depth > 5) return '[MaxDepth]';

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => stripSensitiveDeep(item, depth + 1, seen));
    }
    if (value instanceof Map) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of value.entries()) {
        const keyStr = String(k);
        if (isSensitiveKey(keyStr)) continue;
        out[keyStr] = stripSensitiveDeep(v, depth + 1, seen);
      }
      return out;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (isSensitiveKey(k)) continue;
      out[k] = stripSensitiveDeep(v, depth + 1, seen);
    }
    return out;
  } finally {
    seen.delete(value);
  }
}

/**
 * Recursively flattens a document into dotted columns up to depth 3 while
 * stripping sensitive keys. Matches the client-side full-resource export
 * layout previously in apps/web/src/app/(admin)/export/page.tsx.
 */
export function flattenRecord(
  source: Record<string, unknown>,
  prefix = '',
  target: Record<string, unknown> = {},
  depth = 0,
): Record<string, unknown> {
  for (const [key, value] of Object.entries(source)) {
    if (isSensitiveKey(key)) continue;
    const path = prefix ? `${prefix}.${key}` : key;

    if (value === null || value === undefined) {
      target[path] = '';
    } else if (value instanceof Date) {
      target[path] = value.toISOString();
    } else if (isObjectIdLike(value)) {
      target[path] = value.toHexString();
    } else if (value instanceof Map) {
      target[path] = JSON.stringify(stripSensitiveDeep(value));
    } else if (Array.isArray(value)) {
      target[path] = JSON.stringify(stripSensitiveDeep(value));
    } else if (typeof value === 'object') {
      if (depth >= 3) {
        const named = value as Record<string, unknown>;
        target[path] = named.name ?? named.label ?? JSON.stringify(stripSensitiveDeep(value));
      } else {
        flattenRecord(value as Record<string, unknown>, path, target, depth + 1);
      }
    } else {
      target[path] = value;
    }
  }
  return target;
}
