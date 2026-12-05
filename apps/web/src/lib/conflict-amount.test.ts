import { describe, expect, it } from 'bun:test';
import { amountInputValue, decideConflictAmount } from './conflict-amount';

describe('a conflict only touches the amount when it no longer fits', () => {
  it('keeps a typed amount that still fits the fresh balance', () => {
    // ₹3,000 typed against a form showing ₹9,000, and a colleague's collection
    // leaves ₹5,000 due: the ₹3,000 is still collectible, so it stays.
    expect(decideConflictAmount(3000, 5000)).toEqual({ kind: 'keep' });
  });

  it('keeps a typed amount that equals the fresh balance', () => {
    expect(decideConflictAmount(5000, 5000)).toEqual({ kind: 'keep' });
  });

  it('keeps an amount one paisa under the balance', () => {
    expect(decideConflictAmount(5000, 5000.01)).toEqual({ kind: 'keep' });
  });

  it('ignores a sub-paisa difference rather than clamping it away', () => {
    // 0.001 is half a paisa: not a real overpay, and rounding noise must never
    // be shown to the operator as a reduced amount.
    expect(decideConflictAmount(5000.001, 5000)).toEqual({ kind: 'keep' });
  });

  it('reduces an amount that no longer fits, as an input value', () => {
    expect(decideConflictAmount(9000, 5000)).toEqual({ kind: 'reduce', amount: '5000' });
    expect(decideConflictAmount(6000, 4666.5)).toEqual({ kind: 'reduce', amount: '4666.5' });
  });

  it('closes a settled invoice instead of offering an amount', () => {
    expect(decideConflictAmount(9000, 0)).toEqual({ kind: 'settled' });
    expect(decideConflictAmount(1, 0.0005)).toEqual({ kind: 'settled' });
  });

  it('clamps nothing when the office reported no balance', () => {
    expect(decideConflictAmount(9000, null)).toEqual({ kind: 'unknown' });
  });
});

describe('amountInputValue', () => {
  it('drops trailing zeros but keeps the paise that exist', () => {
    expect(amountInputValue(5000)).toBe('5000');
    expect(amountInputValue(4666.5)).toBe('4666.5');
    expect(amountInputValue(4666.55)).toBe('4666.55');
    expect(amountInputValue(0.5)).toBe('0.5');
  });
});
