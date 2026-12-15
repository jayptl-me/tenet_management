'use client';

/* eslint-disable shadcn/no-inline-styles -- crash pages must not depend on the app stylesheet. */

// Relative on purpose: a crash page must render when the app's module graph is broken, so it may
// not reach through the `@/` alias. BuildingCat is the one drawing that must survive a crash, and
// it imports nothing at all, which is what makes this import safe.
import { BuildingCat } from '../components/ui/BuildingCat';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main
      style={{
        minHeight: '60vh',
        display: 'grid',
        placeItems: 'center',
        padding: '2rem',
        fontFamily:
          'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      <title data-error-title="true">Page Load Error | Tenet PG Management</title>
      <section style={{ maxWidth: '34rem', textAlign: 'center' }}>
        <BuildingCat size={132} />
        <h1 style={{ margin: '0 0 0.75rem', fontSize: '1.5rem', lineHeight: 1.3 }}>
          This page could not finish loading.
        </h1>
        <p style={{ margin: '0 0 1.5rem', lineHeight: 1.6 }}>
          Try again; if the page still does not open, contact the office administrator.
        </p>
        <button
          type="button"
          onClick={reset}
          style={{
            border: '1px solid currentColor',
            borderRadius: '0.5rem',
            background: 'transparent',
            color: 'inherit',
            cursor: 'pointer',
            font: 'inherit',
            fontWeight: 700,
            padding: '0.75rem 1rem',
          }}
        >
          Try again
        </button>
        <p style={{ margin: '0 0 0.25rem', fontSize: '0.875rem', opacity: 0.78 }}>
          Nothing was lost.
        </p>
        <p style={{ margin: '1rem 0 0' }}>
          {/* eslint-disable-next-line next/no-html-link-for-pages -- Intentional full-page anchor fallback when the Next.js router has crashed. */}
          <a
            href="/login"
            style={{ color: 'inherit', textDecoration: 'underline', textUnderlineOffset: '0.2em' }}
          >
            Back to sign in
          </a>
        </p>
      </section>
    </main>
  );
}
