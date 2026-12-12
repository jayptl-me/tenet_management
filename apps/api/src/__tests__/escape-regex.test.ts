import { describe, expect, it } from 'vitest';
import { escapeRegex } from '../lib/routeUtils.js';

describe('escapeRegex', () => {
  it('returns plain alphanumeric strings unchanged', () => {
    expect(escapeRegex('Room 101')).toBe('Room 101');
    expect(escapeRegex('INV-202612-001')).toBe('INV-202612-001');
  });

  it('returns empty string unchanged', () => {
    expect(escapeRegex('')).toBe('');
  });

  it('escapes every regular expression metacharacter', () => {
    const raw = '.*+?^${}()|[]\\';
    const escaped = escapeRegex(raw);
    expect(escaped).toBe('\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\');
    const regex = new RegExp(`^${escaped}$`);
    expect(regex.test(raw)).toBe(true);
    expect(regex.test('anything else')).toBe(false);
  });

  it('matches literal search queries containing dots, plus signs, and parentheses', () => {
    const query = 'user+tag (A.1)';
    const regex = new RegExp(escapeRegex(query), 'i');
    expect(regex.test('Contact user+tag (A.1) today')).toBe(true);
    expect(regex.test('Contact usertag A1 today')).toBe(false);
  });
});
