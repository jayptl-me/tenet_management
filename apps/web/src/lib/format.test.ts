import { describe, expect, it, test } from 'bun:test';
import { formatDateLabel, formatMonthLabel, humanizeMonthText } from './format';

describe('formatMonthLabel', () => {
  it('renders machine months as human months without changing the API value', () => {
    expect(formatMonthLabel('2026-12')).toBe('December 2026');
    expect(formatMonthLabel('')).toBe('-');
    expect(formatMonthLabel('custom')).toBe('custom');
  });
});

test('humanizeMonthText humanizes machine months inside office copy', () => {
  expect(humanizeMonthText('Room Rent - 2026-12')).toBe('Room Rent - December 2026');
});

test('formatDateLabel humanizes ISO dates for people', () => {
  expect(formatDateLabel('2026-12-13')).toBe('13 Dec 2026');
});

import '../app/(admin)/laundry/today.suite.ts';
