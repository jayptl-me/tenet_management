import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

const ADMIN_LIST_PAGES = [
  'invoices',
  'payments',
  'assets',
  'attendance',
  'washing-machines',
  'electricity',
  'visitors',
  'meals',
  'leaves',
  'rooms',
  'tenants',
] as const;

describe('admin list pages use opt-in meta.statusCounts without limit=1 probes', () => {
  for (const page of ADMIN_LIST_PAGES) {
    const source = readFileSync(new URL(`./${page}/page.tsx`, import.meta.url), 'utf8');

    it(`${page}/page.tsx has zero useQueries count probes and requests include=statusCounts`, () => {
      expect(source).not.toContain('useQueries(');
      expect(source).not.toContain("params.set('limit', '1')");
      expect(source).toContain('statusCounts');
    });
  }
});
