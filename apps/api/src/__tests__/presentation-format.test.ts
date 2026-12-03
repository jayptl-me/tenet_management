import { describe, expect, it } from 'vitest';
import { formatHumanDate, formatHumanMonth, formatMoneyINR } from '../lib/presentation.js';
import { formatInvoiceShareText } from '../lib/whatsapp.js';

describe('resident-facing presentation formatters', () => {
  it('formats whole rupees without invented paise', () => {
    expect(formatMoneyINR(8189)).toBe('₹8,189');
  });

  it('keeps genuine paise', () => {
    expect(formatMoneyINR(1234.5)).toBe('₹1,234.50');
  });

  it('formats a date-only business value without timezone drift', () => {
    expect(formatHumanDate('2026-12-01')).toBe('01 Dec 2026');
  });

  it('formats a month key in words', () => {
    expect(formatHumanMonth('2026-12')).toBe('December 2026');
  });
  it('uses the same copy format in a resident WhatsApp share', () => {
    const text = formatInvoiceShareText({
      tenantName: 'Rahul Sharma',
      roomNumber: 'R01',
      month: '2026-12',
      totalAmount: 8189,
      invoiceNumber: 'INV-202612-006',
      upiId: 'office@exampleupi',
    });
    expect(text).toContain('December 2026');
    expect(text).toContain('Amount Due: ₹8,189');
    expect(text).not.toContain('2026-12 is ready');
    expect(text).not.toContain('Rs.');
  });
});
