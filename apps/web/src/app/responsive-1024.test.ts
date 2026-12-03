import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

const dashboard = readFileSync('src/app/(admin)/dashboard/page.tsx', 'utf8');
const tenants = readFileSync('src/app/(admin)/tenants/page.tsx', 'utf8');

describe('1024px admin layout', () => {
  it('keeps dashboard split panels single-column until xl', () => {
    expect(dashboard).not.toContain('lg:grid-cols-3');
    expect(dashboard).not.toContain('lg:col-span-2');
    expect(dashboard).toContain('xl:grid-cols-3');
    expect(dashboard).toContain('xl:col-span-2');
  });

  it('collapses the low-value tenant identity column below xl', () => {
    const kycBlock = tenants.match(/header: 'Identity \(KYC\)'[\s\S]*?className: '([^']+)'/);
    expect(kycBlock?.[1]).toContain('hidden');
    expect(kycBlock?.[1]).toContain('xl:table-cell');
  });
});
