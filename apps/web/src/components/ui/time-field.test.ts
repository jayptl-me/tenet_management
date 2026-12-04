/**
 * The segment machine behind `TimeField`, guarded without a DOM.
 *
 * `TimeField` renders the two segments and moves the caret; the typing rules themselves are pure
 * functions, so they can be proved here. Each case is a complaint the native control earns (Adam
 * Silver, 2022): it auto-advances and then refuses to go back, it cannot take a paste, and it
 * silently swallows an out-of-range digit instead of clamping or clearing.
 */
import { describe, expect, it } from 'bun:test';
import { clearSegment, typeSegment } from './TimeField';

const EMPTY = { hour: '', minute: '' };

describe('typing in the hour segment', () => {
  it('pads a digit that cannot start a two-digit hour, then moves to the minute', () => {
    const result = typeSegment(EMPTY, 'hour', '9');
    expect(result.draft).toEqual({ hour: '09', minute: '' });
    expect(result.focus).toBe('minute');
  });

  it('waits inside the segment while a second digit is still possible', () => {
    const result = typeSegment(EMPTY, 'hour', '2');
    expect(result.draft).toEqual({ hour: '2', minute: '' });
    expect(result.focus).toBe(null);
  });

  it('completes the hour on the second digit and moves on', () => {
    const result = typeSegment({ hour: '2', minute: '' }, 'hour', '23');
    expect(result.draft).toEqual({ hour: '23', minute: '' });
    expect(result.focus).toBe('minute');
  });

  it('clamps an hour that cannot exist', () => {
    expect(typeSegment(EMPTY, 'hour', '25').draft).toEqual({ hour: '23', minute: '' });
  });
});

describe('typing in the minute segment', () => {
  it('keeps a single digit that can take another', () => {
    const result = typeSegment({ hour: '09', minute: '' }, 'minute', '5');
    expect(result.draft).toEqual({ hour: '09', minute: '5' });
    expect(result.focus).toBe(null);
  });

  it('pads a single digit that cannot start a two-digit minute', () => {
    expect(typeSegment({ hour: '09', minute: '' }, 'minute', '7').draft).toEqual({
      hour: '09',
      minute: '07',
    });
  });

  it('clamps a minute above 59 instead of refusing the keystroke', () => {
    const result = typeSegment({ hour: '09', minute: '' }, 'minute', '99');
    expect(result.draft).toEqual({ hour: '09', minute: '59' });
    expect(result.focus).toBe(null);
  });
});

describe('clearing and junk', () => {
  it('empties one segment and leaves the other alone', () => {
    expect(clearSegment({ hour: '09', minute: '30' }, 'minute')).toEqual({
      hour: '09',
      minute: '',
    });
    expect(clearSegment({ hour: '09', minute: '30' }, 'hour')).toEqual({
      hour: '',
      minute: '30',
    });
  });

  it('empties the segment whose text was emptied', () => {
    expect(typeSegment({ hour: '09', minute: '30' }, 'hour', '').draft).toEqual({
      hour: '',
      minute: '30',
    });
  });

  it('ignores text with no digit in it rather than wiping what was typed', () => {
    const before = { hour: '09', minute: '30' };
    expect(typeSegment(before, 'hour', 'x').draft).toEqual(before);
    expect(typeSegment(before, 'minute', ':').draft).toEqual(before);
  });
});
