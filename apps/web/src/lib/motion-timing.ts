/**
 * The interaction ladder, in the units `motion/react` wants (seconds, not ms).
 *
 * The stylesheet owns the ladder - `--duration-press: 80ms` and friends in
 * `app/globals.css`. Components that animate through Tailwind classes read those
 * variables directly. Components that animate through `motion/react` cannot:
 * framer asks for numbers, and a number read back out of `getComputedStyle`
 * would be unavailable during server rendering.
 *
 * So the same ladder is restated here once, and `motion-tokens.test.ts` fails if
 * this file and the stylesheet ever disagree. Two copies that must match, with a
 * guard that bites, beats one copy that half the components cannot read.
 *
 * Jay, 4 Dec: "Each component should open with its proper motion, butter smooth
 * motion." Proper motion means one ladder, not one per author.
 */

/** Milliseconds, because that is how the stylesheet thinks. */
export const LADDER_MS = {
  press: 80,
  hover: 120,
  exit: 120,
  surface: 200,
  large: 240,
  page: 300,
} as const;

/** Seconds, because that is how `motion/react` thinks. */
export const durations = {
  press: LADDER_MS.press / 1000,
  hover: LADDER_MS.hover / 1000,
  exit: LADDER_MS.exit / 1000,
  surface: LADDER_MS.surface / 1000,
  large: LADDER_MS.large / 1000,
  page: LADDER_MS.page / 1000,
} as const;

type Bezier = [number, number, number, number];

export const easings: Record<'outSoft' | 'inSoft' | 'overshoot', Bezier> = {
  /** Arrivals: starts fast, lands softly. */
  outSoft: [0.05, 0.7, 0.1, 1],
  /** Departures: starts slow, leaves quickly. Always the pair of `outSoft`. */
  inSoft: [0.3, 0, 0.8, 0.15],
  /** The only overshoot we allow. ~5%, never a wobble. */
  overshoot: [0.34, 1.3, 0.5, 1],
};

/** Ready-made tweens. Prefer these over writing a duration at the call site. */
export const transitions = {
  /** A panel or menu arriving. */
  arrive: { type: 'tween', duration: durations.surface, ease: easings.outSoft },
  /** Something larger arriving: a calendar, a sheet. */
  arriveLarge: { type: 'tween', duration: durations.large, ease: easings.overshoot },
  /** Anything leaving. Always quicker than the arrival it mirrors. */
  leave: { type: 'tween', duration: durations.exit, ease: easings.inSoft },
  /** A fade with no travel: overlays, skeleton swaps. */
  fade: { type: 'tween', duration: durations.hover, ease: easings.outSoft },
  /** A press. Almost instant, or it reads as lag. */
  press: { type: 'tween', duration: durations.press, ease: easings.outSoft },
} as const;
