import { describe, expect, it } from 'bun:test';
import { sanitizeCSVValue } from './csv';

describe('sanitizeCSVValue', () => {
  it('returns empty quoted string for null and undefined', () => {
    expect(sanitizeCSVValue(null)).toBe('""');
    expect(sanitizeCSVValue(undefined)).toBe('""');
  });

  it('wraps plain strings, numbers, booleans, and empty strings in quotes', () => {
    expect(sanitizeCSVValue('Room 101')).toBe('"Room 101"');
    expect(sanitizeCSVValue(4200)).toBe('"4200"');
    expect(sanitizeCSVValue(true)).toBe('"true"');
    expect(sanitizeCSVValue('')).toBe('""');
  });

  it('doubles embedded quotes and preserves commas and newlines', () => {
    expect(sanitizeCSVValue('A "quoted" value')).toBe('"A ""quoted"" value"');
    expect(sanitizeCSVValue('a,b\nc')).toBe('"a,b\nc"');
  });

  it('neutralizes spreadsheet formula triggers at the start of a value', () => {
    expect(sanitizeCSVValue('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"');
    expect(sanitizeCSVValue('+1234')).toBe('"\'+1234"');
    expect(sanitizeCSVValue('-500')).toBe('"\'-500"');
    expect(sanitizeCSVValue('@cmd')).toBe('"\'@cmd"');
    expect(sanitizeCSVValue('\tindented')).toBe('"\'\tindented"');
    expect(sanitizeCSVValue('\rcarriage')).toBe('"\'\rcarriage"');
  });

  it('neutralizes formula triggers and escapes embedded quotes together', () => {
    expect(sanitizeCSVValue('=HYPERLINK("http://evil.test","click")')).toBe(
      '"\'=HYPERLINK(""http://evil.test"",""click"")"',
    );
  });

  it('does not alter trigger characters that appear after the first character', () => {
    expect(sanitizeCSVValue('user@example.com')).toBe('"user@example.com"');
    expect(sanitizeCSVValue('10-20')).toBe('"10-20"');
    expect(sanitizeCSVValue('a=b+c')).toBe('"a=b+c"');
  });
});
