import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const sourceRoots = ['src'];

const REPLACEMENT_BY_METHOD: Record<'email' | 'url' | 'datetime', string> = {
  email: 'z.email()',
  url: 'z.url()',
  datetime: 'z.iso.datetime()',
};

/**
 * Matches single-line and multi-line `z.string()` chains (optionally with
 * intermediate calls such as `.trim()` or `.max(255)`) that invoke deprecated
 * Zod v3 format methods `.email(`, `.url(`, or `.datetime(`.
 *
 * Intentionally ignores unrelated receivers like `cloudinary.url(`.
 */
const DEPRECATED_FORMAT_CHAIN =
  /\bz\s*\.\s*string\s*\([^)]*\)(?:\s*\.\s*[A-Za-z_$][\w$]*\s*\([^)]*\))*\s*\.\s*(email|url|datetime)\s*\(/g;

function scanText(file: string, text: string): string[] {
  const offenders: string[] = [];
  DEPRECATED_FORMAT_CHAIN.lastIndex = 0;

  let match = DEPRECATED_FORMAT_CHAIN.exec(text);
  while (match !== null) {
    const method = match[1] as 'email' | 'url' | 'datetime';
    const methodOffset = match[0].lastIndexOf(method);
    const callIndex = match.index + methodOffset;
    const line = text.slice(0, callIndex).split('\n').length;
    const replacement = REPLACEMENT_BY_METHOD[method];
    offenders.push(
      `${file}:${line}: deprecated z.string().${method}() is forbidden; use ${replacement} instead`,
    );
    match = DEPRECATED_FORMAT_CHAIN.exec(text);
  }

  return offenders;
}

function tsFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsFiles(path);
    return entry.isFile() && entry.name.endsWith('.ts') ? [path] : [];
  });
}

function legacyStringFormat(method: 'email' | 'url' | 'datetime', message?: string) {
  const base = z.string();
  return message === undefined ? base[method]() : base[method](message);
}

function legacyCallLabel(method: 'email' | 'url' | 'datetime'): string {
  return `z.string()${'.'}${method}()`;
}

describe('zod4 string format static guard', () => {
  it('negative control reports file and line for single-line z.string() email chain', () => {
    const fixture = ['const schema = z.string()', ".email('Invalid email');\n"].join('');
    expect(scanText('fixture.ts', fixture)).toEqual([
      `fixture.ts:1: deprecated ${legacyCallLabel('email')} is forbidden; use z.email() instead`,
    ]);
  });

  it('negative control reports file and line for multi-line z.string() url and datetime chains', () => {
    const fixture = [
      'const schema = z.object({',
      '  photo: z',
      '    .string()',
      "    .url('Photo must be a valid URL'),",
      '  paidAt: z',
      '    .string()',
      '    .trim()',
      "    .datetime('Must be ISO 8601 date string'),",
      '});',
    ].join('\n');

    expect(scanText('fixture.ts', fixture)).toEqual([
      `fixture.ts:4: deprecated ${legacyCallLabel('url')} is forbidden; use z.url() instead`,
      `fixture.ts:8: deprecated ${legacyCallLabel('datetime')} is forbidden; use z.iso.datetime() instead`,
    ]);
  });

  it('ignores unrelated non-Zod calls such as cloudinary.url()', () => {
    const fixture = [
      'export function signedUrl(publicId: string) {',
      '  return cloudinary.url(publicId, { secure: true });',
      '}',
    ].join('\n');

    expect(scanText('storage.service.ts', fixture)).toEqual([]);
  });

  it('all production and test source files contain no deprecated z.string() format calls', () => {
    const files = sourceRoots.flatMap((root) => tsFiles(root));
    expect(files).toContain('src/services/storage.service.ts');
    expect(files).toContain('src/__tests__/payment-zod4-boundary.test.ts');
    expect(files.length).toBeGreaterThan(20);
    const offenders = files.flatMap((file) => scanText(file, readFileSync(file, 'utf8')));
    expect(offenders.join('\n')).toBe('');
  });
});

describe('zod4 string format runtime parity', () => {
  function expectStringParity(
    v4Schema: z.ZodType,
    v3Schema: z.ZodType,
    inputs: Array<string | undefined>,
  ) {
    for (const input of inputs) {
      const v4Result = v4Schema.safeParse(input);
      const v3Result = v3Schema.safeParse(input);
      expect(v4Result.success).toBe(v3Result.success);
      if (v4Result.success && v3Result.success) {
        expect(v4Result.data).toEqual(v3Result.data);
      } else if (!v4Result.success && !v3Result.success) {
        expect(v4Result.error.issues.map((i) => i.message)).toEqual(
          v3Result.error.issues.map((i) => i.message),
        );
      }
    }
  }

  it('preserves parity for .max(255).toLowerCase().trim() email chains', () => {
    const v4Schema = z.email().max(255).toLowerCase().trim();
    const v3Schema = legacyStringFormat('email').max(255).toLowerCase().trim();

    expectStringParity(v4Schema, v3Schema, [
      'Admin@Example.COM',
      'user.name+tag@sub.domain.org',
      'not-an-email',
      '',
      `${'a'.repeat(250)}@example.com`,
    ]);
  });

  it('preserves parity for .transform((v) => v.toLowerCase().trim()) with custom message', () => {
    const v4Schema = z.email('Invalid email format').transform((v) => v.toLowerCase().trim());
    const v3Schema = legacyStringFormat('email', 'Invalid email format').transform((v) =>
      v.toLowerCase().trim(),
    );

    expectStringParity(v4Schema, v3Schema, ['USER@PG.LOCAL', 'bad-email', '']);
    const parsed = v4Schema.parse('USER@PG.LOCAL');
    expect(parsed).toBe('user@pg.local');
  });

  it('preserves parity for .optional().or(z.literal("")) email chains', () => {
    const v4WithMsg = z.email('Invalid email address').optional().or(z.literal(''));
    const v3WithMsg = legacyStringFormat('email', 'Invalid email address')
      .optional()
      .or(z.literal(''));

    expectStringParity(v4WithMsg, v3WithMsg, ['lead@example.com', '', undefined, 'invalid']);

    const v4Default = z.email().optional().or(z.literal(''));
    const v3Default = legacyStringFormat('email').optional().or(z.literal(''));
    expectStringParity(v4Default, v3Default, ['lead@example.com', '', undefined, 'invalid']);
  });

  it('preserves parity for .max(2048, ...).refine(...) URL chains', () => {
    const HTTP_PROTOCOL = /^https?:\/\//i;
    const v4Schema = z
      .url('Photo must be a valid URL')
      .max(2048, 'Photo URL too long')
      .refine((value) => HTTP_PROTOCOL.test(value), 'Photo URL must use http or https');
    const v3Schema = legacyStringFormat('url', 'Photo must be a valid URL')
      .max(2048, 'Photo URL too long')
      .refine((value) => HTTP_PROTOCOL.test(value), 'Photo URL must use http or https');

    expectStringParity(v4Schema, v3Schema, [
      'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg',
      'http://localhost:3000/photo.png',
      'ftp://example.com/photo.png',
      'not-a-url',
      `https://example.com/${'a'.repeat(2040)}`,
    ]);
  });

  it('preserves parity for .default(...) env URL and email schemas', () => {
    const v4Url = z.url().default('http://localhost:3000');
    const v3Url = legacyStringFormat('url').default('http://localhost:3000');
    expectStringParity(v4Url, v3Url, ['https://app.example.com', undefined, 'not-a-url']);

    const v4Email = z.email().default('admin@pgmanagement.local');
    const v3Email = legacyStringFormat('email').default('admin@pgmanagement.local');
    expectStringParity(v4Email, v3Email, ['ops@example.com', undefined, 'invalid']);
  });

  it('preserves parity for z.iso.datetime() with custom messages and .optional()', () => {
    const v4Required = z.iso.datetime('Must be ISO 8601 date string');
    const v3Required = legacyStringFormat('datetime', 'Must be ISO 8601 date string');
    expectStringParity(v4Required, v3Required, [
      '2026-12-11T10:30:00.000Z',
      '2026-12-11',
      'not-a-date',
    ]);

    const v4Optional = z.iso.datetime().optional();
    const v3Optional = legacyStringFormat('datetime').optional();
    expectStringParity(v4Optional, v3Optional, ['2026-12-11T10:30:00Z', undefined, '2026-12-11']);
  });

  it('documents non-string input behavior while preserving field error key for HTTP 400 responses', () => {
    // Passing a string message directly to z.email('msg'), z.url('msg'), or
    // z.iso.datetime('msg') also returns 'msg' when a non-string input arrives,
    // whereas the deprecated ZodString format methods returned Zod's default
    // invalid_type message. Both fail with a ZodError under the same field key
    // so errors.ts still returns HTTP 400 VALIDATION_ERROR with the same
    // details.fields key.
    const cases = [
      {
        field: 'email',
        message: 'Invalid email format',
        v4: z.object({ email: z.email('Invalid email format') }),
        v3: z.object({ email: legacyStringFormat('email', 'Invalid email format') }),
        payload: { email: 123 },
      },
      {
        field: 'photo',
        message: 'Photo must be a valid URL',
        v4: z.object({ photo: z.url('Photo must be a valid URL') }),
        v3: z.object({ photo: legacyStringFormat('url', 'Photo must be a valid URL') }),
        payload: { photo: 123 },
      },
      {
        field: 'paidAt',
        message: 'Must be ISO 8601 date string',
        v4: z.object({ paidAt: z.iso.datetime('Must be ISO 8601 date string') }),
        v3: z.object({ paidAt: legacyStringFormat('datetime', 'Must be ISO 8601 date string') }),
        payload: { paidAt: 123 },
      },
    ] as const;

    for (const { field, message, v4, v3, payload } of cases) {
      const v4Result = v4.safeParse(payload);
      const v3Result = v3.safeParse(payload);
      expect(v4Result.success).toBe(false);
      expect(v3Result.success).toBe(false);
      if (!v4Result.success && !v3Result.success) {
        const v4Fields = v4Result.error.flatten().fieldErrors as Record<string, string[]>;
        const v3Fields = v3Result.error.flatten().fieldErrors as Record<string, string[]>;
        expect(Object.keys(v4Fields)).toEqual([field]);
        expect(Object.keys(v3Fields)).toEqual([field]);
        expect(v4Fields[field]).toEqual([message]);
        expect(v3Fields[field]?.[0]).toMatch(/expected string/i);
      }
    }
  });
});
