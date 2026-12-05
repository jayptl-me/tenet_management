'use client';

import type { ReactNode } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { HelpCircle } from 'lucide-react';

/**
 * The question mark beside a rule.
 *
 * Jay's rule (Q44 = A, 5 Dec 2026): one mistake-stopping sentence stays visible above the form and
 * everything else goes behind a question mark. The alternative - a paragraph of explanation above
 * every control - is what made the tenant KYC card score 4 out of 10: four grey sentences above two
 * upload tiles, and the one thing that matters (is the identity here or not) buried in the middle of
 * them.
 *
 * This is deliberately the smallest possible panel: a muted 16px glyph, one popover on the same
 * dropdown rung the other small surfaces use (`.motion-pop`, 200ms in and 120ms out), the same
 * radius and border tokens as a menu, and no arrow - a helper panel that points at nothing reads as
 * a tooltip, and this is a place to read two lines, not a label to hover.
 */
export function InfoHint({
  label,
  children,
  side = 'top',
}: {
  /** What the button is for, read aloud. Never the answer itself. */
  label: string;
  children: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
}) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={label}
          className="control-press inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-(--color-text-muted) transition-colors duration-(--duration-hover) ease-(--ease-out-soft) hover:text-(--color-text-primary) focus-visible:ring-2 focus-visible:ring-(--color-brand-400) focus-visible:outline-none"
        >
          <HelpCircle className="h-3.5 w-3.5" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side={side}
          sideOffset={6}
          collisionPadding={10}
          className="motion-pop z-50 max-w-[min(22rem,calc(100vw-1.25rem))] rounded-(--radius-md) border border-(--border-color) bg-(--color-card-bg) p-3 text-xs leading-relaxed font-medium text-(--color-text-secondary) shadow-(--shadow-dropdown) outline-none"
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

InfoHint.displayName = 'InfoHint';
