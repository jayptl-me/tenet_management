import { describe, expect, it } from 'bun:test';
import { formatMonthLabel } from './format';

describe('formatMonthLabel', () => {
  it('renders machine months as human months without changing the API value', () => {
    expect(formatMonthLabel('2026-12')).toBe('December 2026');
    expect(formatMonthLabel('')).toBe('-');
    expect(formatMonthLabel('custom')).toBe('custom');
  });
});
