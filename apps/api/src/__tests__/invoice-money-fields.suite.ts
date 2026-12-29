import { describe, expect, it } from 'vitest';
import {
  withInvoiceMoneyFields,
  type InvoiceSettlement,
} from '../services/payment-status.service.js';

describe('withInvoiceMoneyFields', () => {
  it('attaches paidAmount and balance from matching settlements while preserving row fields', () => {
    const rows = [
      { _id: 'inv-1', invoiceNumber: 'INV-001', totalAmount: 8000 },
      { _id: 'inv-2', invoiceNumber: 'INV-002', totalAmount: 5000 },
    ];
    const settlements = new Map<string, InvoiceSettlement>([
      ['inv-1', { totalAmount: 8000, paidAmount: 3000, balance: 5000 }],
      ['inv-2', { totalAmount: 5000, paidAmount: 6500, balance: 0 }],
    ]);

    expect(withInvoiceMoneyFields(rows, settlements)).toEqual([
      {
        _id: 'inv-1',
        invoiceNumber: 'INV-001',
        totalAmount: 8000,
        paidAmount: 3000,
        balance: 5000,
      },
      { _id: 'inv-2', invoiceNumber: 'INV-002', totalAmount: 5000, paidAmount: 6500, balance: 0 },
    ]);
  });

  it('keeps balance as null when the settlement has an unknown total', () => {
    const rows = [{ _id: 'inv-unknown', invoiceNumber: 'INV-003' }];
    const settlements = new Map<string, InvoiceSettlement>([
      ['inv-unknown', { totalAmount: null, paidAmount: 1200, balance: null }],
    ]);

    expect(withInvoiceMoneyFields(rows, settlements)).toEqual([
      { _id: 'inv-unknown', invoiceNumber: 'INV-003', paidAmount: 1200, balance: null },
    ]);
  });

  it('defaults paidAmount to 0 and balance to null when a settlement is missing or _id is absent', () => {
    const rows = [
      { _id: 'inv-missing', invoiceNumber: 'INV-004', totalAmount: 4000 },
      { invoiceNumber: 'INV-NO-ID', totalAmount: 4000 },
    ];
    const settlements = new Map<string, InvoiceSettlement>();

    expect(withInvoiceMoneyFields(rows, settlements)).toEqual([
      {
        _id: 'inv-missing',
        invoiceNumber: 'INV-004',
        totalAmount: 4000,
        paidAmount: 0,
        balance: null,
      },
      { invoiceNumber: 'INV-NO-ID', totalAmount: 4000, paidAmount: 0, balance: null },
    ]);
  });
});
