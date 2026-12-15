/**
 * Animation variants for use with the 'motion' library (Framer Motion successor).
 * Provides consistent micro-interaction patterns across the entire application.
 *
 * Usage:
 *   import { fadeScaleIn, staggerContainer } from '@/lib/animations';
 *   <motion.div variants={staggerContainer} initial="hidden" animate="visible">
 *     <motion.div variants={fadeScaleIn}>...</motion.div>
 *   </motion.div>
 */

import type { Variants, Transition } from 'motion/react';
import { transitions } from './motion-timing';

// ── Internal Transition Presets ───────────────────────

/** Medium tween — entrance animations, content transitions */
const transitionTweenMed: Transition = {
  type: 'tween',
  duration: 0.25,
  ease: [0.4, 0, 0.2, 1],
};

/** Slow tween — page transitions, modal reveals */
const transitionTweenSlow: Transition = {
  type: 'tween',
  duration: 0.35,
  ease: [0.4, 0, 0.2, 1],
};

// ── Variants: Fade & Scale ────────────────────────────

export const fadeScaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: transitionTweenMed,
  },
};

// ── Variants: Directional Fade ────────────────────────

export const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: transitionTweenMed,
  },
};

// ── Variants: Modals ──────────────────────────────────

/** Modal overlay backdrop */
export const modalOverlay: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: transitions.fade,
  },
  exit: {
    opacity: 0,
    transition: transitions.leave,
  },
};

/** Modal content panel */
export const modalContent: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: 8 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: transitions.arriveLarge,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 4,
    transition: transitions.leave,
  },
};

// ── Variants: Container (stagger children) ────────────

export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.04,
    },
  },
};

// ── Page Transitions ──────────────────────────────────

export const pageReveal: Variants = {
  initial: { opacity: 0, scale: 0.98 },
  animate: {
    opacity: 1,
    scale: 1,
    transition: transitionTweenSlow,
  },
  exit: {
    opacity: 0,
    scale: 0.99,
    transition: { duration: 0.12 },
  },
};

// ── Notification Bell ─────────────────────────────────

export const bellRing: Variants = {
  rest: { rotate: 0 },
  ring: {
    rotate: [0, -12, 10, -8, 6, -4, 0],
    transition: {
      duration: 0.5,
      ease: 'easeInOut',
    },
  },
};

// ── Collapsible Section ───────────────────────────────

export const collapse: Variants = {
  hidden: {
    height: 0,
    opacity: 0,
    overflow: 'hidden',
    transition: { type: 'tween', duration: 0.2, ease: [0.4, 0, 0.2, 1] },
  },
  visible: {
    height: 'auto',
    opacity: 1,
    overflow: 'hidden',
    transition: { type: 'tween', duration: 0.25, ease: [0.4, 0, 0.2, 1] },
  },
};
