/**
 * The segment machine behind `TimeField`, guarded without a DOM.
 *
 * `TimeField` renders the two segments and moves the caret; the typing rules themselves are pure
 * functions, so they can be proved here. Each case is a complaint the native control earns (Adam
 * Silver, 2022): it auto-advances and then refuses to go back, it cannot take a paste, and it
 * silently swallows an out-of-range digit instead of clamping or clearing.
 *
 * The field must never *write* a time the typist did not type. An out-of-range segment is refused
 * outright: `27` in the hour slot is not quietly recorded as `23`.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { clearSegment, typeSegment } from './TimeField';
import { clampTime, joinTime, settleValue } from '../../lib/time-field';

const EMPTY = { hour: '', minute: '' };

/** Source with block and line comments removed, so a note cannot satisfy a check. */
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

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

  it('refuses an hour that cannot exist instead of writing a different one', () => {
    // `27` is not an hour. The field must not turn it into `23` and hand that to the form as a
    // real check-in time; the keystroke is refused and the draft stays exactly as it was.
    const before = { hour: '2', minute: '' };
    const attempted = typeSegment(before, 'hour', '27');
    expect(attempted.draft).toEqual(before);
    expect(attempted.focus).toBe(null);
    expect(joinTime(attempted.draft)).toBe(''); // and nothing is committed

    const whole = typeSegment(EMPTY, 'hour', '25');
    expect(whole.draft).toEqual(EMPTY);
    expect(joinTime(whole.draft)).toBe('');
  });

  it('still accepts every legal hour exactly as typed', () => {
    expect(typeSegment(EMPTY, 'hour', '00').draft).toEqual({ hour: '00', minute: '' });
    expect(typeSegment(EMPTY, 'hour', '09').draft).toEqual({ hour: '09', minute: '' });
    expect(typeSegment(EMPTY, 'hour', '23').draft).toEqual({ hour: '23', minute: '' });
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

  it('refuses a minute above 59 instead of writing `59`', () => {
    // `99` is not a minute. It must not become `59`, which is a real time the typist never meant.
    const before = { hour: '09', minute: '' };
    const attempted = typeSegment(before, 'minute', '99');
    expect(attempted.draft).toEqual(before);
    expect(attempted.focus).toBe(null);
    expect(joinTime(attempted.draft)).toBe('');
  });

  it('leaves the time already on screen alone when the new minute is refused', () => {
    const settled = { hour: '09', minute: '30' };
    const attempted = typeSegment(settled, 'minute', '99');
    expect(attempted.draft).toEqual(settled);
    expect(joinTime(attempted.draft)).toBe('09:30');
  });

  it('still accepts every legal minute exactly as typed', () => {
    expect(typeSegment({ hour: '09', minute: '' }, 'minute', '00').draft).toEqual({
      hour: '09',
      minute: '00',
    });
    expect(typeSegment({ hour: '09', minute: '' }, 'minute', '59').draft).toEqual({
      hour: '09',
      minute: '59',
    });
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
    expect(cleared.echo).toBeNull(); // the echo describes one trip out and back, then it is spent
    echo = cleared.echo;

    // With the echo spent, the same time coming back must refill - and that is the state the
    // component is really in here, so the assertion is about the behaviour rather than about a
    // null that happened to make it true.
    expect(echo).toBeNull();
    const restored = settleValue('09:30', echo);
    expect(restored.keepDraft).toBe(false);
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
    // Finding 19: pinning the call is not enough - a rewrite may keep the call and throw the
    // answer away (`settleValue(value, emitted); setDraft(...)`), which ships the same bug.
    expect(source).toContain('if (!settled.keepDraft)');
    expect(/if \(!settled\.keepDraft\) \{\s*const next = splitTime\(value\);/.test(source)).toBe(
      true,
    );
  });
});

/**
 * An empty time reads as a shape, not as debris.
 *
 * The two segments used to show `--` and `--`, so a blank field looked like a
 * row of punctuation: on the payments form the eye read it as a broken value
 * rather than as "no time yet". A hint of the mask (`09` and `00`) says the
 * field takes a time and that it is currently empty, in the same two digits the
 * caret will replace.
 */
describe('an empty time field shows the mask', () => {
  /**
   * The two segment inputs, found the way the browser finds them: by `maxLength={2}`.
   *
   * Findings 9 and 20 of the 2026-12-05 self-review: counting every `placeholder=` in the file tied
   * the guard to the file's total attribute count, and pinning the placeholder alone left
   * `value={draft.hour || '--'}` green - which re-ships the dash pair under a mask. So each input's
   * tag is read whole, and the mask only counts when the value has no fallback beside it.
   */
  function segmentInputs(source: string): string[] {
    return [...source.matchAll(/<input\b[^>]*maxLength=\{2\}[^>]*>/g)].map((match) => match[0]);
  }

  function maskProblems(source: string): string[] {
    const inputs = segmentInputs(source);
    const problems: string[] = [];
    if (inputs.length !== 2) problems.push(`expected two segment inputs, found ${inputs.length}`);
    for (const tag of inputs) {
      const placeholder = /placeholder="([^"]*)"/.exec(tag)?.[1];
      if (placeholder === undefined || !/^\d\d$/.test(placeholder)) {
        problems.push(`"${placeholder ?? 'none'}" is not a two-digit mask`);
      }
      const value = /\bvalue=\{([^}]*)\}/.exec(tag)?.[1];
      if (value === undefined) {
        problems.push('the segment input does not take its value from the draft');
      } else if (/\|\||\?\?/.test(value)) {
        problems.push(
          `the segment value carries a fallback (${value.trim()}), which can show a dash`,
        );
      }
    }
    return problems;
  }

  it('shows digits in both segments, never a dash pair', () => {
    const source = readFileSync(new URL('./TimeField.tsx', import.meta.url), 'utf8');
    expect(maskProblems(source)).toEqual([]);
  });

  it('catches the dash pair that shipped (negative control)', () => {
    const shipped =
      '<input maxLength={2} value={draft.hour} placeholder="--" />' +
      '<input maxLength={2} value={draft.minute} placeholder="--" />';
    const problems = maskProblems(shipped);
    expect(problems.join(' | ')).toContain('"--" is not a two-digit mask');
    expect(maskProblems('<input maxLength={2} placeholder="09" />').join(' | ')).toContain(
      'expected two segment inputs, found 1',
    );
  });

  it('catches a mask hidden behind a fallback value (negative control)', () => {
    // The shape finding 9 named: the placeholder is right, the value puts the dashes back.
    const fallback =
      '<input maxLength={2} value={draft.hour || \'--\'} placeholder="09" />' +
      '<input maxLength={2} value={draft.minute} placeholder="00" />';
    expect(maskProblems(fallback).join(' | ')).toContain('carries a fallback');
  });
});

describe('a bound is enforced where a time is committed, not only when the field is left', () => {
  it('clamps below the minimum and above the maximum, and leaves the rest alone', () => {
    expect(clampTime('09:00', '10:00', undefined)).toBe('10:00');
    expect(clampTime('18:30', undefined, '17:00')).toBe('17:00');
    expect(clampTime('12:00', '10:00', '17:00')).toBe('12:00');
    expect(clampTime('', '10:00', '17:00')).toBe('');
    expect(clampTime('12:00')).toBe('12:00');
  });

  it('the common-times chip commits the bound instead of the chip', () => {
    const source = withoutComments(
      readFileSync(new URL('./TimePicker.tsx', import.meta.url), 'utf8'),
    );
    const onPick = /onPick=\{\(time\) => \{([\s\S]{0,200}?)\}\}/.exec(source)?.[1] ?? '';
    expect(onPick).toContain('clampTime(time, min, max)');
  });

  it('the date-time commit bounds the whole timestamp', () => {
    const source = withoutComments(
      readFileSync(new URL('./DateTimePicker.tsx', import.meta.url), 'utf8'),
    );
    const commit = /const commit = \(\) => \{([\s\S]{0,400}?)\n  \};/.exec(source)?.[1] ?? '';
    expect(commit).toContain('clampTime(');
  });

  it('a pasted time lands on the bound too', () => {
    const source = withoutComments(
      readFileSync(new URL('./TimeField.tsx', import.meta.url), 'utf8'),
    );
    expect(source).toContain('onChange(clampTime(parsed, min, max))');
  });

  it('goes red on the shipped chip line (negative control)', () => {
    const chipIsClamped = (body: string) => body.includes('clampTime(');
    expect(chipIsClamped('onChange(time); setOpen(false);')).toBe(false);
    expect(chipIsClamped('onChange(clampTime(time, min, max)); setOpen(false);')).toBe(true);
  });
});
