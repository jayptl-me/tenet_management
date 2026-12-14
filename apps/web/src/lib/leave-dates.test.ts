import { describe, expect, it } from 'bun:test';
import { fromOf, inclusiveDays, toOf } from './leave-dates';

describe('fromOf', () => {
  it('prefers fromDate over startDate', () => {
    expect(fromOf({ fromDate: '2026-04-01', startDate: '2026-04-02' })).toBe('2026-04-01');
  });

  it('falls back to startDate when fromDate is missing or null', () => {
    expect(fromOf({ startDate: '2026-04-02' })).toBe('2026-04-02');
    expect(fromOf({ fromDate: null, startDate: '2026-04-02' })).toBe('2026-04-02');
  });

  it('returns an empty string when neither field is present', () => {
    expect(fromOf({})).toBe('');
  });
});

describe('toOf', () => {
  it('prefers toDate over endDate', () => {
    expect(toOf({ toDate: '2026-04-05', endDate: '2026-04-06' })).toBe('2026-04-05');
  });

  it('falls back to endDate when toDate is missing or null', () => {
    expect(toOf({ endDate: '2026-04-06' })).toBe('2026-04-06');
    expect(toOf({ toDate: null, endDate: '2026-04-06' })).toBe('2026-04-06');
  });

  it('returns an empty string when neither field is present', () => {
    expect(toOf({})).toBe('');
  });
});

describe('inclusiveDays', () => {
  it('counts single-day and multi-day ranges inclusively', () => {
    expect(inclusiveDays('2026-04-01', '2026-04-01')).toBe(1);
    expect(inclusiveDays('2026-04-01', '2026-04-05')).toBe(5);
    expect(inclusiveDays('2026-01-31', '2026-02-02')).toBe(3);
  });

  it('returns 0 when the start date is after the end date', () => {
    expect(inclusiveDays('2026-04-10', '2026-04-05')).toBe(0);
  });

  it('returns 0 for empty or invalid date strings', () => {
    expect(inclusiveDays('', '2026-04-05')).toBe(0);
    expect(inclusiveDays('2026-04-01', '')).toBe(0);
    expect(inclusiveDays('not-a-date', '2026-04-05')).toBe(0);
    expect(inclusiveDays('2026-04-01', 'invalid')).toBe(0);
  });
});
