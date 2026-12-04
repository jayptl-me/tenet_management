import { ChevronDown, Info } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * The explanation a list page carries under its table, cut down to the one sentence that stops a
 * mistake. Everything else waits behind the question mark.
 *
 * Jay's ruling (Q44 = A, 4 Dec 2026): "one sentence stays visible, the rest goes behind a question
 * mark" - and the sentence must be the one that stops a mistake, never a summary of the prose. The
 * thirteen admin pages each used to print a 100-230 word essay here, which is the product's
 * defining slop tell: the one line that would have prevented a wrong reading was buried in the
 * middle of it.
 *
 * Built on the native `details`/`summary` pair on purpose: it is keyboard operable, it announces
 * its state, it survives a dead stylesheet, and browser find-in-page reveals the folded text - a
 * button plus `useState` gives none of those for free. The motion is the chevron turning on open;
 * a height animation needs JavaScript and would trade all four of those for 150ms.
 */
export function PageNotes({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <div className="text-2xs font-medium text-(--color-text-muted)">
      <p className="flex items-start gap-1">
        <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
        <span>{summary}</span>
      </p>

      <details className="group mt-1.5">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full border border-(--border-color) px-1.5 py-0.5 transition-colors duration-(--transition-duration) hover:border-(--color-brand-500) hover:text-(--color-brand-700) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-brand-500) [&::-webkit-details-marker]:hidden">
          <span aria-hidden className="font-display leading-none">
            ?
          </span>
          <ChevronDown
            className="h-3 w-3 transition-transform duration-(--transition-duration-slow) group-open:rotate-180"
            aria-hidden
          />
          <span className="sr-only">What else this page does</span>
        </summary>

        <div className="mt-1.5 max-w-[80ch] space-y-1 border-l border-(--border-color) pl-2.5 leading-relaxed">
          {children}
        </div>
      </details>
    </div>
  );
}
