import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BREADCRUMB_DETAIL_LABELS,
  ERROR_DOCUMENT_TITLE,
  formatDocumentTitle,
  getSegmentLabel,
  MONGO_ID_RE,
  RESOURCE_SINGULAR_LABELS,
  resolveDocumentTitle,
  resolveRouteTitle,
  ROUTE_SEGMENT_LABELS,
  sanitizeDocumentTitle,
  SITE_TITLE,
  TITLE_SUFFIX,
} from './route-titles';

const SAMPLE_OBJECT_ID = '507f1f77bcf86cd799439011';
const APP_DIR = fileURLToPath(new URL('../app', import.meta.url));
const BREADCRUMBS_PATH = fileURLToPath(
  new URL('../components/admin/Breadcrumbs.tsx', import.meta.url),
);

function collectRoutePaths(dir: string): string[] {
  const routes: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      routes.push(...collectRoutePaths(fullPath));
    } else if (entry.isFile() && entry.name === 'page.tsx') {
      const rel = relative(APP_DIR, dir)
        .split(sep)
        .filter((segment) => segment && !(segment.startsWith('(') && segment.endsWith(')')))
        .map((segment) =>
          segment.startsWith('[') && segment.endsWith(']') ? SAMPLE_OBJECT_ID : segment,
        );
      routes.push(rel.length === 0 ? '/' : `/${rel.join('/')}`);
    }
  }
  return routes.sort();
}

describe('route-titles registry', () => {
  it('resolves every page.tsx route in apps/web/src/app/ to a unique descriptive title', () => {
    const routes = collectRoutePaths(APP_DIR);
    expect(routes.length).toBeGreaterThanOrEqual(88);

    const seenTitles = new Map<string, string>();
    for (const route of routes) {
      const fullTitle = resolveDocumentTitle(route);
      expect(fullTitle).not.toBe(SITE_TITLE);
      expect(fullTitle.endsWith(TITLE_SUFFIX)).toBe(true);
      expect(fullTitle.toLowerCase()).not.toContain(SAMPLE_OBJECT_ID);

      const topic = fullTitle.slice(0, -TITLE_SUFFIX.length).trim();
      expect(topic.length).toBeGreaterThan(0);

      const duplicate = seenTitles.get(fullTitle);
      expect(duplicate).toBeUndefined();
      seenTitles.set(fullTitle, route);
    }
  });

  it('maps static public, auth, and admin routes cleanly', () => {
    expect(resolveDocumentTitle('/')).toBe('Home | Tenet PG Management');
    expect(resolveDocumentTitle('/login')).toBe('Sign In | Tenet PG Management');
    expect(resolveDocumentTitle('/reset-password')).toBe('Reset Password | Tenet PG Management');
    expect(resolveDocumentTitle('/crash-capture')).toBe('Crash Capture | Tenet PG Management');
    expect(resolveDocumentTitle('/dashboard')).toBe('Dashboard | Tenet PG Management');
    expect(resolveDocumentTitle('/settings')).toBe('Settings | Tenet PG Management');
    expect(resolveDocumentTitle('/audit-logs')).toBe('Audit trail | Tenet PG Management');
    expect(resolveDocumentTitle('/export')).toBe('Data Export | Tenet PG Management');
  });

  it('maps CRUD resource routes including washing-machines without leaking ObjectIds', () => {
    expect(resolveDocumentTitle('/tenants')).toBe('Tenants | Tenet PG Management');
    expect(resolveDocumentTitle('/tenants/new')).toBe('New Tenant | Tenet PG Management');
    expect(resolveDocumentTitle(`/tenants/${SAMPLE_OBJECT_ID}`)).toBe(
      'Tenant Details | Tenet PG Management',
    );
    expect(resolveDocumentTitle(`/tenants/${SAMPLE_OBJECT_ID}/edit`)).toBe(
      'Edit Tenant | Tenet PG Management',
    );

    expect(resolveDocumentTitle('/washing-machines')).toBe(
      'Washing Machines | Tenet PG Management',
    );
    expect(resolveDocumentTitle('/washing-machines/new')).toBe(
      'New Washing Machine | Tenet PG Management',
    );
    expect(resolveDocumentTitle(`/washing-machines/${SAMPLE_OBJECT_ID}`)).toBe(
      'Washing Machine Details | Tenet PG Management',
    );
    expect(resolveDocumentTitle(`/washing-machines/${SAMPLE_OBJECT_ID}/edit`)).toBe(
      'Edit Washing Machine | Tenet PG Management',
    );
  });

  it('normalizes trailing slashes, query strings, and unknown fallback paths', () => {
    expect(resolveRouteTitle('/invoices/?status=overdue#top')).toBe('Invoices');
    expect(resolveDocumentTitle(`/${SAMPLE_OBJECT_ID}`)).toBe('Page Details | Tenet PG Management');
    expect(resolveDocumentTitle(null)).toBe('Home | Tenet PG Management');
    expect(formatDocumentTitle('Tenants | Tenet PG Management')).toBe(
      'Tenants | Tenet PG Management',
    );
    expect(formatDocumentTitle(SITE_TITLE)).toBe('Home | Tenet PG Management');
    expect(ERROR_DOCUMENT_TITLE).toBe('Page Load Error | Tenet PG Management');
  });

  it('shares segment labels with Breadcrumbs including washing-machines', () => {
    expect(ROUTE_SEGMENT_LABELS['washing-machines']).toBe('Washing Machines');
    expect(RESOURCE_SINGULAR_LABELS['washing-machines']).toBe('Washing Machine');
    expect(BREADCRUMB_DETAIL_LABELS['washing-machines']).toBe('Washing Machine');
    expect(getSegmentLabel('washing-machines')).toBe('Washing Machines');
    expect(getSegmentLabel(SAMPLE_OBJECT_ID, 'washing-machines')).toBe('Washing Machine');
    expect(getSegmentLabel(SAMPLE_OBJECT_ID, 'tenants')).toBe('Tenant');
    expect(MONGO_ID_RE.test(SAMPLE_OBJECT_ID)).toBe(true);

    const breadcrumbsSource = readFileSync(BREADCRUMBS_PATH, 'utf8');
    expect(breadcrumbsSource).toContain("from '@/lib/route-titles'");
  });

  it('sanitizes dynamic headings to block ObjectIds and sensitive PII while allowing safe titles', () => {
    expect(sanitizeDocumentTitle('Amit Verma')).toBe('Amit Verma');
    expect(sanitizeDocumentTitle('INV-2026-0001')).toBe('INV-2026-0001');
    expect(sanitizeDocumentTitle('Room 101')).toBe('Room 101');
    expect(sanitizeDocumentTitle('LG Front Load #2')).toBe('LG Front Load #2');
    expect(sanitizeDocumentTitle('December 12, 2026')).toBe('December 12, 2026');

    expect(sanitizeDocumentTitle('')).toBeNull();
    expect(sanitizeDocumentTitle('   ')).toBeNull();
    expect(sanitizeDocumentTitle(SITE_TITLE)).toBeNull();
    expect(sanitizeDocumentTitle(SAMPLE_OBJECT_ID)).toBeNull();
    expect(sanitizeDocumentTitle(`Tenant ${SAMPLE_OBJECT_ID}`)).toBeNull();
    expect(sanitizeDocumentTitle('amit@example.com')).toBeNull();
    expect(sanitizeDocumentTitle('Amit (+91 9876543210)')).toBeNull();
    expect(sanitizeDocumentTitle('9876543210')).toBeNull();
    expect(sanitizeDocumentTitle('Aadhaar 1234 5678 9012')).toBeNull();
  });
});
