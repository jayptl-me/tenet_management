/**
 * The time arithmetic behind the pickers, tested without a DOM.
 *
 * Each block is a defect the native control has, and the reason this app writes its own field:
 * one stored format, typing that does not fight back, and a paste it can actually read. The last
 * block is the negative control: the same assertions are run against a broken normaliser and must
 * fail, which is the only proof that the assertions above can bite.
 */
import { describe, expect, it } from 'bun:test';
import {
  currentTimeHHmm,
  digitsOf,
  joinTime,
  nextSegmentText,
  normalizeTime,
  shiftTime,
  splitTime,
} from './time-field';

describe('splitTime / joinTime keep one stored format', () => {
  it('splits a stored value into two-digit parts', () => {
    expect(splitTime('09:30')).toEqual({ hour: '09', minute: '30' });
    expect(splitTime('21:05')).toEqual({ hour: '21', minute: '05' });
  });

  it('returns empty parts for anything that is not a two-digit time', () => {
    expect(splitTime('')).toEqual({ hour: '', minute: '' });
    expect(splitTime(undefined)).toEqual({ hour: '', minute: '' });
    expect(splitTime(null)).toEqual({ hour: '', minute: '' });
    expect(splitTime('9:30')).toEqual({ hour: '', minute: '' });
    expect(splitTime('24:00')).toEqual({ hour: '', minute: '' });
    expect(splitTime('09:60')).toEqual({ hour: '', minute: '' });
  });

  it('joins only a complete, in-range pair, and yields the empty string otherwise', () => {
    expect(joinTime({ hour: '09', minute: '30' })).toBe('09:30');
    expect(joinTime({ hour: '9', minute: '30' })).toBe('');
    expect(joinTime({ hour: '09', minute: '' })).toBe('');
    expect(joinTime({ hour: '24', minute: '00' })).toBe('');
    expect(joinTime({ hour: '09', minute: '60' })).toBe('');
  });

  it('round-trips through the stored form without ever producing a Date', () => {
    const value = joinTime(splitTime('14:45'));
    expect(value).toBe('14:45');
    expect(typeof value).toBe('string');
  });
});

describe('normalizeTime takes what a person types or pastes', () => {
  it('accepts the common spellings of the same time', () => {
    expect(normalizeTime('09:30')).toBe('09:30');
    expect(normalizeTime('0930')).toBe('09:30');
    expect(normalizeTime('930')).toBe('09:30');
    expect(normalizeTime('9:30 pm')).toBe('21:30');
    expect(normalizeTime('9.30pm')).toBe('21:30');
    expect(normalizeTime('21:30')).toBe('21:30');
    expect(normalizeTime('12:00 am')).toBe('00:00');
    expect(normalizeTime('12:00 pm')).toBe('12:00');
    expect(normalizeTime('7 pm')).toBe('19:00');
  });

  it('returns the empty string when it is not a time yet', () => {
    expect(normalizeTime('')).toBe('');
    expect(normalizeTime('abc')).toBe('');
    expect(normalizeTime('25:00')).toBe('');
    expect(normalizeTime('09:75')).toBe('');
  });
});

describe('the segment machine never invents a value', () => {
  it('pads a digit that cannot start a two-digit hour and finishes the segment', () => {
    expect(nextSegmentText('hour', '9', false)).toBe('09');
    expect(nextSegmentText('hour', '2', false)).toBe('2');
  });

  it('returns a two-digit hour in range unchanged and refuses one above the ceiling', () => {
    expect(nextSegmentText('hour', '23', false)).toBe('23');
    expect(nextSegmentText('hour', '00', false)).toBe('00');
    // Not `23`: an out-of-range hour is refused, never clamped to a different real time.
    expect(nextSegmentText('hour', '93', false)).toBe(null);
    expect(nextSegmentText('hour', '24', false)).toBe(null);
  });

  it('keeps a minute that can still take a digit, and refuses one above 59', () => {
    expect(nextSegmentText('minute', '5', false)).toBe('5');
    expect(nextSegmentText('minute', '7', false)).toBe('07');
    expect(nextSegmentText('minute', '59', false)).toBe('59');
    expect(nextSegmentText('minute', '99', false)).toBe(null);
  });

  it('ignores text with no digit in it', () => {
    expect(nextSegmentText('hour', 'x', false)).toBe('');
  });

  it('strips everything that is not a digit, in order', () => {
    expect(digitsOf('9:3 0pm')).toBe('930');
    expect(digitsOf('09:30')).toBe('0930');
  });
});

describe('time arithmetic for the arrow keys', () => {
  it('shifts and wraps at midnight', () => {
    expect(shiftTime('23:50', 15)).toBe('00:05');
    expect(shiftTime('00:05', -15)).toBe('23:50');
    expect(shiftTime('09:00', 60)).toBe('10:00');
  });

  it('reads the wall clock as HH:mm from a fixed date', () => {
    expect(currentTimeHHmm(new Date(2026, 11, 4, 9, 5))).toBe('09:05');
    expect(currentTimeHHmm(new Date(2026, 11, 4, 21, 30))).toBe('21:30');
  });
});

/**
 * The negative control. The same body of assertions must fail against a normaliser that does not
 * normalise, which is the proof that each assertion above can actually bite.
 */
describe('the helper assertions reject a broken normaliser (negative control)', () => {
  function assertNormalizes(normalize: (raw: string) => string) {
    expect(normalize('09:30')).toBe('09:30');
    expect(normalize('0930')).toBe('09:30');
    expect(normalize('9:30 pm')).toBe('21:30');
  }

  it('a pass-through string is rejected', () => {
    const broken = (raw: string) => raw.trim();
    expect(() => assertNormalizes(broken)).toThrow();
  });

  it('a normaliser that forgets the AM/PM conversion is rejected', () => {
    const broken = (raw: string) => {
      const match = /^(\d{1,2})\s*[:.]\s*(\d{2})\s*(am|pm)?$/.exec(raw.trim().toLowerCase());
      if (!match) return '';
      return `${match[1].padStart(2, '0')}:${match[2]}`;
    };
    expect(() => assertNormalizes(broken)).toThrow();
  });

  it('the real normaliser passes the same body', () => {
    expect(() => assertNormalizes(normalizeTime)).not.toThrow();
  });
});

import "../components/ui/time-field.suite.ts";
