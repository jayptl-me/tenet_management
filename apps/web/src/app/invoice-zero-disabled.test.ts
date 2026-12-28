import { describe, expect, it } from 'bun:test';
import { invoiceWriteBlocked } from '../lib/invoice-writes';

describe('invoice zero-total write guard', () => {
  it('blocks zero, negative and non-finite invoice totals', () => {
    for (const total of [
      0,
      -1,
      -500.25,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      expect(invoiceWriteBlocked(total)).toBe(true);
    }
  });

  it('allows an ordinary positive invoice total', () => {
    expect(invoiceWriteBlocked(1)).toBe(false);
    expect(invoiceWriteBlocked(2500.75)).toBe(false);
  });
});
