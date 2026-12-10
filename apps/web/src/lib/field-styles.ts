/**
 * Shared field / control class fragments.
 * All design systems (saas, brutalist, neumorphic, soft-ui) resolve via CSS variables.
 * Prefer these over ad-hoc Tailwind surface utilities so light/dark stay consistent.
 */

import { clsx } from 'clsx';

/** Forced-colors-safe CSS outline focus indicator backed by theme tokens. */
export const focusOutlineVisible =
  'focus-visible:outline-solid focus-visible:outline-[length:var(--focus-ring-width)] focus-visible:outline-offset-[var(--focus-ring-offset)] focus-visible:outline-[color:var(--focus-ring-color)]';

/** Base interactive control chrome (input, select, textarea). */
export const fieldControlBase = clsx(
  'w-full min-h-10 rounded-[var(--radius-md)] border bg-[color:var(--color-field-bg)]',
  'py-2 px-3.5 text-sm font-medium text-[color:var(--color-text-primary)]',
  'placeholder:text-[color:var(--color-text-muted)]',
  'shadow-[var(--shadow-xs)]',
  'transition-[background-color,border-color,box-shadow] duration-[var(--transition-duration)] ease-[var(--transition-easing)]',
  'hover:bg-[color:var(--color-field-bg-hover)] hover:border-[color:var(--color-field-border-hover)]',
  focusOutlineVisible,
  'focus:bg-[color:var(--color-card-bg)] focus:border-[color:var(--border-color-focus)] focus:shadow-none',
  'disabled:cursor-not-allowed disabled:opacity-[var(--disabled-opacity)] disabled:bg-[color:var(--disabled-bg)] disabled:shadow-none',
);

/** Compact control chrome for dense filter bars (same tokens, smaller metrics). */
export const fieldControlCompact = clsx(
  'w-full min-h-8 rounded-[var(--radius-md)] border bg-[color:var(--color-field-bg)]',
  'py-1.5 px-3 text-xs font-semibold text-[color:var(--color-text-primary)]',
  'placeholder:text-[color:var(--color-text-muted)]',
  'shadow-[var(--shadow-xs)]',
  'transition-[background-color,border-color,box-shadow] duration-[var(--transition-duration)] ease-[var(--transition-easing)]',
  'hover:bg-[color:var(--color-field-bg-hover)] hover:border-[color:var(--color-field-border-hover)]',
  focusOutlineVisible,
  'focus:bg-[color:var(--color-card-bg)] focus:border-[color:var(--border-color-focus)] focus:shadow-none',
  'disabled:cursor-not-allowed disabled:opacity-[var(--disabled-opacity)] disabled:bg-[color:var(--disabled-bg)] disabled:shadow-none',
);

export const fieldControlBorderOk = 'border-[color:var(--color-field-border)]';

export const fieldControlBorderError = clsx(
  'border-[color:var(--border-color-error)]',
  'focus-visible:outline-[color:var(--color-danger-400)] focus:border-[color:var(--border-color-error)]',
);

export const fieldLabelClass = 'text-[13px] font-semibold text-[color:var(--color-text-primary)]';

export const fieldHintClass = 'text-[11px] font-medium text-[color:var(--color-text-secondary)]';

export const fieldErrorClass = 'text-[12px] font-medium text-[color:var(--color-danger-600)]';

export const fieldHelperClass = 'text-[12px] font-medium text-[color:var(--color-text-secondary)]';

export const surfaceCardClass = clsx(
  'rounded-[var(--radius-xl)] border border-[color:var(--border-color)]',
  'bg-[color:var(--color-card-bg)] shadow-[var(--shadow-card)]',
  'transition-[border-color,box-shadow] duration-[var(--transition-duration)] ease-[var(--transition-easing)]',
);

/** Dashboard / list panel surface (alias for consistent SaaS panels). */
export const surfacePanelClass = surfaceCardClass;

/** Nested surface (e.g. section blocks inside a card). */
export const surfaceNestedClass = clsx(
  'rounded-[var(--radius-lg)] border border-[color:var(--border-color)]',
  'bg-[color:var(--color-field-bg)]',
);

/**
 * Section label inside multi-block forms.
 * Sentence-case product hierarchy (not tiny tracked uppercase eyebrows).
 */
export const formSectionTitleClass = clsx(
  'font-display text-sm font-bold tracking-tight',
  'text-[color:var(--color-text-primary)]',
);

/** Standard form action bar (footer). */
export const formActionsBarClass = clsx(
  'flex flex-col-reverse items-stretch justify-end gap-3',
  'border-t border-[color:var(--border-color)] pt-5',
  'sm:flex-row sm:items-center',
);

/** Page-level vertical rhythm for admin CRUD views. */
export const pageStackClass = 'space-y-6';
