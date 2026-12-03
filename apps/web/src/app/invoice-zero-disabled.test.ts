import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

const source = readFileSync('src/app/(admin)/invoices/new/page.tsx', 'utf8');

describe('invoice zero-total submit state', () => {
  it('uses the already-computed total to disable a zero invoice write', () => {
    const submit = source.match(/<Button\s+type="submit"[\s\S]*?<\/Button>/)?.[0] ?? '';
    expect(submit).toContain('disabled={totalInvoiceAmount <= 0}');
  });
});
