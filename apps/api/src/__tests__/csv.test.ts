import { describe, it, expect } from 'vitest';
import {
  isSensitiveKey,
  sanitizeCsvCell,
  formatCsvRow,
  formatCsvHeader,
  stripSensitiveDeep,
  flattenRecord,
} from '../lib/csv.js';

describe('csv utilities', () => {
  describe('isSensitiveKey', () => {
    it('flags sensitive credential and internal keys regardless of casing or punctuation', () => {
      expect(isSensitiveKey('__v')).toBe(true);
      expect(isSensitiveKey('password')).toBe(true);
      expect(isSensitiveKey('passwordHash')).toBe(true);
      expect(isSensitiveKey('password_hash')).toBe(true);
      expect(isSensitiveKey('refresh-token')).toBe(true);
      expect(isSensitiveKey('apiSecret')).toBe(true);
      expect(isSensitiveKey('ntfyTopic')).toBe(true);
      expect(isSensitiveKey('tempPassword')).toBe(true);
      expect(isSensitiveKey('passwordResetToken')).toBe(true);
      expect(isSensitiveKey('passwordResetExpires')).toBe(true);
      expect(isSensitiveKey('salt')).toBe(true);
    });

    it('allows normal business field names', () => {
      expect(isSensitiveKey('name')).toBe(false);
      expect(isSensitiveKey('email')).toBe(false);
      expect(isSensitiveKey('roomNumber')).toBe(false);
      expect(isSensitiveKey('status')).toBe(false);
      expect(isSensitiveKey('monthlyRent')).toBe(false);
    });
  });

  describe('sanitizeCsvCell', () => {
    it('formats null, undefined, Date, ObjectId-like, objects, and primitives', () => {
      expect(sanitizeCsvCell(null)).toBe('""');
      expect(sanitizeCsvCell(undefined)).toBe('""');
      expect(sanitizeCsvCell(new Date('2026-04-01T12:00:00.000Z'))).toBe(
        '"2026-04-01T12:00:00.000Z"',
      );
      expect(
        sanitizeCsvCell({
          _bsontype: 'ObjectId',
          toHexString: () => '507f1f77bcf86cd799439011',
        }),
      ).toBe('"507f1f77bcf86cd799439011"');
      expect(sanitizeCsvCell({ ok: true })).toBe('"{""ok"":true}"');
      expect(sanitizeCsvCell(42)).toBe('"42"');
      expect(sanitizeCsvCell('hello "world"')).toBe('"hello ""world"""');
    });

    it('neutralizes CWE-1236 formula triggers at the start of cells', () => {
      expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe(`"'=SUM(A1:A2)"`);
      expect(sanitizeCsvCell('+CMD("calc")')).toBe(`"'+CMD(""calc"")"`);
      expect(sanitizeCsvCell('-2+3')).toBe(`"'-2+3"`);
      expect(sanitizeCsvCell('@SUM(A1)')).toBe(`"'@SUM(A1)"`);
      expect(sanitizeCsvCell('\t1+1')).toBe(`"'\t1+1"`);
      expect(sanitizeCsvCell('\r=1+1')).toBe(`"'\r=1+1"`);
    });
  });

  describe('formatCsvRow', () => {
    it('joins sanitized cells with commas and terminates with CRLF', () => {
      expect(formatCsvRow(['Alice', '=1+1', null, 100])).toBe(`"Alice","'=1+1","","100"\r\n`);
    });
  });

  describe('formatCsvHeader', () => {
    it('neutralizes formula triggers in dynamic headers and escapes quotes', () => {
      const header = formatCsvHeader([
        'Name',
        '=HYPERLINK("http://evil")',
        '+CMD',
        '-1',
        '@SUM',
        '\tTab',
        '\rCr',
        'Quoted "Col"',
      ]);
      expect(header).toBe(
        `"Name","'=HYPERLINK(""http://evil"")","'+CMD","'-1","'@SUM","'\tTab","'\rCr","Quoted ""Col"""\r\n`,
      );
    });
  });

  describe('stripSensitiveDeep', () => {
    it('is exported and strips sensitive keys across nested objects, arrays, and Maps', () => {
      const nestedMap = new Map<string, unknown>([
        ['safeKey', 'ok'],
        ['accessToken', 'leak-token'],
        [
          'inner',
          new Map<string, unknown>([
            ['password', 'leak-pass'],
            ['label', 'visible'],
          ]),
        ],
      ]);

      const cleaned = stripSensitiveDeep({
        user: {
          name: 'Aarav',
          passwordHash: 'secret-hash',
          entries: [{ refreshToken: 'rt-1', label: 'keep' }],
          meta: nestedMap,
        },
        __v: 0,
      });

      expect(cleaned).toEqual({
        user: {
          name: 'Aarav',
          entries: [{ label: 'keep' }],
          meta: {
            safeKey: 'ok',
            inner: { label: 'visible' },
          },
        },
      });
    });

    it('fails closed past depth 5 instead of returning raw nested objects with secrets', () => {
      const deep = {
        l1: {
          l2: {
            l3: {
              l4: {
                l5: {
                  l6: {
                    password: 'super-secret-password',
                    apiSecret: 'super-secret-key',
                  },
                },
              },
            },
          },
        },
      };

      const cleaned = stripSensitiveDeep(deep);
      const serialized = JSON.stringify(cleaned);
      expect(serialized).not.toContain('super-secret-password');
      expect(serialized).not.toContain('super-secret-key');
      expect(serialized).toContain('[MaxDepth]');
    });

    it('guards against circular object references without throwing RangeError', () => {
      const node: Record<string, unknown> = {
        name: 'root',
        secretKey: 'should-be-stripped',
      };
      node.self = node;

      const cleaned = stripSensitiveDeep(node) as Record<string, unknown>;
      expect(cleaned.name).toBe('root');
      expect(cleaned.secretKey).toBeUndefined();
      expect(cleaned.self).toBe('[Circular]');
      expect(() => JSON.stringify(cleaned)).not.toThrow();
    });

    it('preserves shared non-circular sibling references', () => {
      const shared = { label: 'shared-item', token: 'hidden' };
      const cleaned = stripSensitiveDeep({ first: shared, second: shared }) as Record<
        string,
        unknown
      >;
      expect(cleaned).toEqual({
        first: { label: 'shared-item' },
        second: { label: 'shared-item' },
      });
    });
  });

  describe('flattenRecord', () => {
    it('flattens up to depth 3, strips sensitive keys, and fails closed on deep secrets', () => {
      const oid = {
        _bsontype: 'ObjectId',
        toHexString: () => '507f1f77bcf86cd799439011',
      };
      const date = new Date('2026-05-01T00:00:00.000Z');
      const mapVal = new Map<string, unknown>([
        ['ok', 'yes'],
        ['password', 'hidden-map-pass'],
      ]);

      const flat = flattenRecord({
        _id: oid,
        createdAt: date,
        empty: null,
        passwordHash: 'top-secret',
        meta: mapVal,
        items: [
          {
            l1: {
              l2: {
                l3: {
                  l4: {
                    l5: {
                      secret: 'deep-array-secret',
                    },
                  },
                },
              },
            },
          },
        ],
        a: {
          b: {
            c: {
              d: { name: 'Named Deep' },
              e: { info: 'ok', apiToken: 'hidden-token' },
            },
          },
        },
      });

      expect(flat._id).toBe('507f1f77bcf86cd799439011');
      expect(flat.createdAt).toBe('2026-05-01T00:00:00.000Z');
      expect(flat.empty).toBe('');
      expect(flat.passwordHash).toBeUndefined();
      expect(flat.meta).toBe('{"ok":"yes"}');
      expect(flat['a.b.c.d']).toBe('Named Deep');
      expect(flat['a.b.c.e']).toBe('{"info":"ok"}');
      expect(String(flat.items)).not.toContain('deep-array-secret');
    });
  });
});
