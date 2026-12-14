import { describe, expect, it } from 'bun:test';
import { INVOICE_MONEY_KEY, TENANT_DUES_KEY } from './query-keys';

describe('TENANT_DUES_KEY', () => {
  it('returns the canonical tenant dues tuple', () => {
    expect(TENANT_DUES_KEY('507f1f77bcf86cd799439011')).toEqual([
      'tenants',
      '507f1f77bcf86cd799439011',
      'dues',
    ]);
  });

  it('produces distinct keys for distinct tenants', () => {
    expect(TENANT_DUES_KEY('tenant-a')).not.toEqual(TENANT_DUES_KEY('tenant-b'));
  });
});

describe('INVOICE_MONEY_KEY', () => {
  it('returns the canonical invoice money tuple', () => {
    expect(INVOICE_MONEY_KEY('507f1f77bcf86cd799439022')).toEqual([
      'invoices',
      '507f1f77bcf86cd799439022',
      'money',
    ]);
  });

  it('produces distinct keys for distinct invoices', () => {
    expect(INVOICE_MONEY_KEY('inv-1')).not.toEqual(INVOICE_MONEY_KEY('inv-2'));
  });
});
