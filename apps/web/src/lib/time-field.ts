/**
 * The time arithmetic behind `TimePicker`, kept out of the component so it can be tested without a
 * DOM. Three jobs, and each one is a defect the native control has:
 *
 * 1. **One stored format.** `"HH:mm"`, 24-hour, no seconds, no zone. The native control stores
 *    `HH:mm` too but *displays* per the OS locale, so the same value reads `14:30` in one browser
 *    and `2:30 PM` in another and nobody can tell whether that is a bug or a setting.
 * 2. **Typing that does not fight back.** The native control auto-advances and then refuses to go
 *    back: "If the user made a mistake, they have to move the focus back to the hour slot… it may
 *    not be clear that the focus can be moved back by pressing Left" (Adam Silver, 2022).
 * 3. **Paste.** The native control cannot take a pasted time at all. `normalizeTime` accepts
 *    `09:30`, `0930`, `9:30 pm`, `9.30pm` and `21:30`.
 *
 * Nothing here reads the locale, because the value never depends on it: 21:30 is 21:30.
 */

export interface TimeParts {
  /** Two digits, `00`-`23`. Empty string when the field holds nothing. */
  hour: string;
  /** Two digits, `00`-`59`. Empty string when the field holds nothing. */
  minute: string;
}

const EMPTY: TimeParts = { hour: '', minute: '' };

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** `"09:30"` → `{ hour: '09', minute: '30' }`; anything else → empty parts. */
export function splitTime(value: string | undefined | null): TimeParts {
  if (!value) return EMPTY;
  const match = /^(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return EMPTY;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return EMPTY;
  return { hour: match[1], minute: match[2] };
}

/** Parts back to the stored form. An incomplete field is the empty string, never `undefined`. */
export function joinTime(parts: TimeParts): string {
  if (parts.hour.length !== 2 || parts.minute.length !== 2) return '';
  const hour = Number(parts.hour);
  const minute = Number(parts.minute);
  if (hour > 23 || minute > 59) return '';
  return `${parts.hour}:${parts.minute}`;
}

/**
 * Hold a committed value inside its bounds.
 *
 * Both forms this module and the date-time picker store compare correctly as strings: `"HH:mm"` by
 * the minute, and `"YYYY-MM-DDTHH:mm"` by the day first. An empty value is nothing to clamp - a
 * field being cleared must stay cleared. Clamping (rather than refusing) is what the field already
 * did when it was left, so every other commit path - a chip, a paste, the date-time picker's Done
 * - now agrees with the blur instead of skipping the bound entirely.
 */
export function clampTime(value: string, min?: string, max?: string): string {
  if (value === '') return value;
  if (min && value < min) return min;
  if (max && value > max) return max;
  return value;
}

/**
 * Take whatever a person typed or pasted and return `"HH:mm"`, or `''` when it is not a time yet.
 *
 * `''` is the answer for a half-typed value on purpose: a field that guesses is worse than a field
 * that waits, and the caller can tell "no time" from "some time" without a second flag.
 */
export function normalizeTime(raw: string): string {
  if (!raw) return '';
  const text = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  const match = /^(\d{1,2})\s*[:.\s]\s*(\d{2})\s*(am|pm)?$|^(\d{1,2})\s*(am|pm)$|^(\d{3,4})$/.exec(
    text,
  );
  if (!match) return '';

  let hour: number;
  let minute: number;
  let period: string | undefined;

  if (match[1] !== undefined) {
    hour = Number(match[1]);
    minute = Number(match[2]);
    period = match[3];
  } else if (match[4] !== undefined) {
    hour = Number(match[4]);
    minute = 0;
    period = match[5];
  } else {
    const digits = match[6];
    hour = Number(digits.slice(0, digits.length - 2));
    minute = Number(digits.slice(-2));
  }

  if (period === 'pm' && hour < 12) hour += 12;
  if (period === 'am' && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return '';
  return `${pad2(hour)}:${pad2(minute)}`;
}

/**
 * What a segment becomes after a keystroke, or `null` when the keystroke cannot be part of a real
 * time.
 *
 * Kept as one function with a `segment` argument rather than two copies, because the two segments
 * differ in exactly one number (their ceiling) and two copies drift.
 *
 * `null` is a refusal, never an empty value: `27` in the hour slot is not an hour, and the field
 * must not rewrite it to `23`. Clamping would hand the form a timestamp the typist did not type,
 * which is how a mistyped check-in is recorded on the wrong hour (control audit, row 2).
 */
export function nextSegmentText(
  segment: 'hour' | 'minute',
  raw: string,
  hour12: boolean,
): string | null {
  const digits = raw.replace(/\D/g, '').slice(0, 2);
  if (digits === '') return '';
  const ceiling = segment === 'hour' ? (hour12 ? 12 : 23) : 59;
  const floor = segment === 'hour' && hour12 ? 1 : 0;
  const value = Number(digits);
  if (digits.length === 1) {
    // A digit that could still take a second digit stays one character long, so the caller can
    // tell "still typing" (`2` on its way to `23`) from "this segment is done". A digit that
    // cannot start a two-digit value is the whole value already, so it is padded and finished:
    // `9` in a 24-hour hour segment means `09`, not `90`.
    const canTakeAnother = segment === 'hour' ? (hour12 ? value === 1 : value <= 2) : value <= 5;
    if (canTakeAnother) return digits;
    // Below the segment's floor (only possible on a 12-hour clock) is not a value either; padding
    // it up would be the same guess in a different place, so it is refused like the rest.
    if (value < floor) return null;
    return pad2(value);
  }
  if (value < floor || value > ceiling) return null;
  return digits;
}

/** Add minutes to a stored value, wrapping at midnight. Used by the arrow keys. */
export function shiftTime(value: string, minutes: number): string {
  const parts = splitTime(value);
  const base = parts.hour ? Number(parts.hour) * 60 + Number(parts.minute) : 0;
  const next = (((base + minutes) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(next / 60))}:${pad2(next % 60)}`;
}

/** Every digit a person typed, in order, so `9:3 0pm` and `0930` mask the same. */
export function digitsOf(text: string): string {
  return text.replace(/\D/g, '');
}

/** The wall clock right now as `HH:mm`. Accepts a `Date` only as a test seam, never as a value. */
export function currentTimeHHmm(now: Date = new Date()): string {
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

/**
 * What the field does when the parent hands it a new `value`.
 *
 * `echo` is the value this field last sent out. A field the operator half-cleared stores `''` while
 * one segment still shows digits, so that echo coming back must not overwrite the draft. The draft is
 * only kept for the one round trip the echo describes; the echo is spent as soon as it is read, so a
 * later value that happens to equal it is still adopted.
 */
export function settleValue(
  value: string,
  echo: string | null,
): { keepDraft: boolean; echo: string | null } {
  // The echo is spent here, win or lose: it describes exactly one trip out and back.
  return { keepDraft: echo !== null && echo === value, echo: null };
}
