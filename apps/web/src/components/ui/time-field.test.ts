/**
 * The segment machine behind `TimeField`, guarded without a DOM.
 *
 * `TimeField` renders the two segments and moves the caret; the typing rules themselves are pure
 * functions, so they can be proved here. Each case is a complaint the native control earns (Adam
 * Silver, 2022): it auto-advances and then refuses to go back, it cannot take a paste, and it
 * silently swallows an out-of-range digit instead of clamping or clearing.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { clearSegment, typeSegment } from './TimeField';
import { settleValue } from '../../lib/time-field';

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

describe('a value the parent hands back', () => {
  it('refills the segments when the same time returns after the field was cleared', () => {
    // What the form does today: it clears the field, then puts the saved time back.
    let echo: string | null = '09:30'; // the operator typed 09:30 and the field sent it out

    const echoed = settleValue('09:30', echo);
    expect(echoed.keepDraft).toBe(true); // the digits just typed stay on screen
    echo = echoed.echo;

    const cleared = settleValue('', echo);
    expect(cleared.keepDraft).toBe(false);
    echo = cleared.echo;

    const restored = settleValue('09:30', echo);
    expect(restored.keepDraft).toBe(false); // the same time coming back must refill
  });

  it('keeps the digits a half-cleared field still shows', () => {
    // The operator emptied the hour: the field stores '' while the minute still reads 30.
    expect(settleValue('', '').keepDraft).toBe(true);
  });

  it('is the path the component itself takes', () => {
    // A helper nobody calls proves nothing: pin the component to it so a rewrite that goes back to
    // comparing the echo inline fails here instead of shipping the empty-segments bug again.
    const source = readFileSync(new URL('./TimeField.tsx', import.meta.url), 'utf8');
    expect(source).toContain('settleValue(value, emitted)');
    expect(source).not.toContain('emitted !== value');
  });
});
