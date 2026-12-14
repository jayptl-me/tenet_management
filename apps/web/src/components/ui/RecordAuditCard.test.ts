import { describe, expect, it } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  RECORD_AUDIT_PREFIX,
  buildAuditLogHref,
  formatAuditSummary,
  recordAuditQueryKey,
} from './RecordAuditCard';

const ADMIN_APP_DIR = resolve(import.meta.dir, '../../app/(admin)');

const EXPECTED_ADMIN_DETAIL_PAGES = [
  'assets',
  'attendance',
  'complaints',
  'electricity',
  'enquiries',
  'floors',
  'guardians',
  'invoices',
  'laundry',
  'leaves',
  'meals',
  'menus',
  'notices',
  'notifications',
  'payments',
  'rooms',
  'services',
  'tenants',
  'visitors',
  'washing-machines',
] as const;

describe('RecordAuditCard helpers', () => {
  it('builds a properly encoded deep-link to /audit-logs', () => {
    expect(buildAuditLogHref('invoice', '65f1a2b3c4d5e6f7a8b9c005')).toBe(
      '/audit-logs?resource=invoice&resourceId=65f1a2b3c4d5e6f7a8b9c005',
    );
    expect(buildAuditLogHref('daily_menu', 'menu/2026-12-10')).toBe(
      '/audit-logs?resource=daily_menu&resourceId=menu%2F2026-12-10',
    );
  });

  it('builds deterministic TanStack Query keys under RECORD_AUDIT_PREFIX', () => {
    expect(RECORD_AUDIT_PREFIX).toEqual(['record-audit']);
    expect(recordAuditQueryKey('tenant', '65f1a2b3c4d5e6f7a8b9c002')).toEqual([
      'record-audit',
      'tenant',
      '65f1a2b3c4d5e6f7a8b9c002',
    ]);
  });

  it('summarizes audit entry details concisely without exposing raw objects', () => {
    expect(
      formatAuditSummary({
        _id: '1',
        action: 'update',
        details: { status: 'paid', reason: 'Settled via UPI', amount: 12500 },
      }),
    ).toBe('Settled via UPI');

    expect(
      formatAuditSummary({
        _id: '2',
        action: 'update',
        details: { previousStatus: 'pending', status: 'paid' },
      }),
    ).toBe('Status changed from pending to paid');

    expect(
      formatAuditSummary({
        _id: '3',
        action: 'visitor_approve',
        details: { transition: 'arrive' },
      }),
    ).toBe('transition: arrive');

    expect(
      formatAuditSummary({
        _id: '4',
        action: 'create',
        details: { nested: { ignored: true } },
      }),
    ).toBeUndefined();
  });
});

describe('Admin detail page RecordAuditCard coverage', () => {
  it('renders RecordAuditCard on every admin [id]/page.tsx route', () => {
    const discovered = readdirSync(ADMIN_APP_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .filter((entry) => existsSync(join(ADMIN_APP_DIR, entry.name, '[id]', 'page.tsx')))
      .map((entry) => entry.name)
      .sort();

    expect(discovered).toEqual([...EXPECTED_ADMIN_DETAIL_PAGES].sort());

    const missingCard: string[] = [];
    for (const dir of discovered) {
      const pagePath = join(ADMIN_APP_DIR, dir, '[id]', 'page.tsx');
      const source = readFileSync(pagePath, 'utf8');
      if (!source.includes('RecordAuditCard') || !source.includes('<RecordAuditCard')) {
        missingCard.push(dir);
      }
    }

    expect(missingCard).toEqual([]);
  });

  it('removes the unfiltered client-side audit fetch from invoices/[id]/page.tsx', () => {
    const invoicePagePath = join(ADMIN_APP_DIR, 'invoices', '[id]', 'page.tsx');
    const source = readFileSync(invoicePagePath, 'utf8');

    expect(source).not.toContain('audit-logs?resource=invoice&limit=100');
    expect(source).not.toContain('does not accept a resourceId filter');
    expect(source).toContain('<RecordAuditCard');
    expect(source).toContain('resource="invoice"');
  });
});
