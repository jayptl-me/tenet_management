/* eslint-disable shadcn/no-inline-styles -- the mascot lives on crash and empty pages, which must
   not depend on the app stylesheet: every paint value here is an inline var() with a clay fallback. */

/**
 * The building cat.
 *
 * Jay picked it on 3 Dec 2026 (A-008): "the building cat, because it is warm and because it does the
 * most work - an empty state that reads as a *place* rather than a failure changes how a person
 * reads it." Two constraints, both his: drawn in our own hand (no borrowed asset, no icon library),
 * and one asset for both themes.
 *
 * Three decisions worth stating, because each one is a choice and not a default:
 *
 * 1. **Inline styles and a local <style> block, not Tailwind.** These pages are the app's last line
 *    of defence: `error.tsx` and `global-error.tsx` must still read when the stylesheet never
 *    arrived. That is the same reason those two files already carry their own inline styles.
 * 2. **One asset for both themes, proved by var().** The line work is `currentColor`, so it takes
 *    the text colour of whatever theme is loaded; the body fills with `--color-card-bg` so the cat
 *    sits on the page rather than on a card outline of its own; the collar is `--color-brand-500`.
 *    Each carries the clay value as a fallback, so on a crash page with no theme at all the cat is
 *    still a warm one. There is no second dark drawing.
 * 3. **One entrance, one slow blink, and both stand still under reduced motion.** The blink is a
 *    vertical squash of the eye group rather than a lid shape: it reads at 40px and needs no extra
 *    geometry to keep in step with the face.
 */
export function BuildingCat({ size = 160 }: { size?: number }) {
  const stroke = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  // stroke first, then the fill: `stroke` carries `fill: 'none'`, so spreading it last would leave
  // the body transparent - which is what typecheck caught as TS2783.
  const body = { ...stroke, fill: 'var(--color-card-bg, #fffbf6)' };

  return (
    <svg
      aria-hidden="true"
      className="tenet-cat-in"
      width={size}
      height={(size / 200) * 160}
      viewBox="0 0 200 160"
      role="presentation"
      style={{ overflow: 'visible', display: 'block', margin: '0 auto' }}
    >
      <style>{`
        @keyframes tenet-cat-in {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes tenet-cat-blink {
          0%, 88%, 100% { transform: scaleY(1); }
          91%           { transform: scaleY(0.1); }
          94%           { transform: scaleY(1); }
        }
        .tenet-cat-in { animation: tenet-cat-in 320ms ease-out both; }
        .tenet-cat-blink {
          animation: tenet-cat-blink 7s ease-in-out infinite;
          transform-box: fill-box;
          transform-origin: center;
        }
        @media (prefers-reduced-motion: reduce) {
          .tenet-cat-in,
          .tenet-cat-blink { animation: none !important; }
        }
      `}</style>

      {/* the floor, drawn as one hand line rather than a rule */}
      <path d="M20 149 C60 144 140 144 180 149" {...stroke} opacity={0.35} />

      {/* tail, then body, so the body's fill covers the join */}
      <path d="M140 140 C162 138 176 126 170 110 C166 98 152 100 152 110" {...stroke} />
      <path d="M74 100 C60 114 56 134 60 147 L140 147 C144 134 140 114 126 100" {...body} />

      {/* ears behind the head */}
      <path d="M74 44 L70 20 L92 32" {...body} />
      <path d="M126 44 L130 20 L108 32" {...body} />
      <path d="M78 40 L75 26 L87 33" {...stroke} opacity={0.5} />
      <path d="M122 40 L125 26 L113 33" {...stroke} opacity={0.5} />

      {/* head */}
      <path
        d="M70 62 C70 40 82 30 100 30 C118 30 130 40 130 62 C130 82 118 94 100 94 C82 94 70 82 70 62 Z"
        {...body}
      />

      {/* eyes: the one thing that moves */}
      <g className="tenet-cat-blink">
        <circle cx={88} cy={63} r={2.6} fill="currentColor" />
        <circle cx={112} cy={63} r={2.6} fill="currentColor" />
      </g>

      <path d="M96 72 L104 72 L100 77 Z" fill="currentColor" />
      <path d="M100 77 q-5 6 -9 3" {...stroke} />
      <path d="M100 77 q5 6 9 3" {...stroke} />
      <path d="M68 68 L48 64" {...stroke} opacity={0.5} />
      <path d="M68 73 L48 74" {...stroke} opacity={0.5} />
      <path d="M68 78 L49 84" {...stroke} opacity={0.5} />
      <path d="M132 68 L152 64" {...stroke} opacity={0.5} />
      <path d="M132 73 L152 74" {...stroke} opacity={0.5} />
      <path d="M132 78 L151 84" {...stroke} opacity={0.5} />

      {/* collar: the only colour in the drawing, and it is the product's own accent */}
      <path d="M80 85 q20 7 40 0" {...stroke} stroke="var(--color-brand-500, #b4553a)" />
      <circle cx={100} cy={90} r={2.6} fill="var(--color-brand-500, #b4553a)" />

      {/* paws on the floor line */}
      <path d="M74 147 q6 -5 12 0" {...stroke} />
      <path d="M114 147 q6 -5 12 0" {...stroke} />
    </svg>
  );
}
