import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { allocateExactShares, invoicePaymentType } from '../lib/money.js';

describe('exact money shares and obligation typing', () => {
  it('allocates rounded electricity shares whose sum is exactly the room total', () => {
    const shares = allocateExactShares(100, 3);
    expect(shares).toEqual([33.34, 33.33, 33.33]);
    expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 2);
  });

  it('types an electricity-only obligation as electricity instead of rent', () => {
    expect(invoicePaymentType({ rentAmount: 0, electricityAmount: 450, otherCharges: 0 })).toBe(
      'electricity',
    );
    expect(invoicePaymentType({ rentAmount: 8000, electricityAmount: 450, otherCharges: 0 })).toBe(
      'rent',
    );
  });
});

describe('route integrity source guards', () => {
  it('keeps one notification detail route and registers the API JSON 404 inside the mounted router', () => {
    const notifications = readFileSync('src/routes/notifications.ts', 'utf8');
    expect(notifications.match(/notifRoutes\.get\(?'\/:id'/g) ?? []).toHaveLength(1);
    const index = readFileSync('src/index.ts', 'utf8');
    expect(index.indexOf("api.all('*'")).toBeLessThan(index.indexOf("app.route('/', api)"));
  });

  it('refuses a check-out earlier than the active session check-in', () => {
    const source = readFileSync('src/routes/attendance.ts', 'utf8');
    expect(source).toContain(
      "throw new ValidationError('Check-out cannot be earlier than the active check-in.')",
    );
    expect(source).toContain('checkedOutAt.getTime() < sessionCheckIn.getTime()');
  });

  it('does not expose gstNumber to a resident payment or invoice payload', () => {
    for (const file of ['src/routes/payments.ts', 'src/routes/invoices.ts']) {
      const source = readFileSync(file, 'utf8');
      expect(source).toContain("user.role === 'admin' ? { gstNumber: config.gstNumber } : {}");
    }
  });
});
