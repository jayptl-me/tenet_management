'use client';

/* eslint-disable shadcn/no-inline-styles -- crash pages must not depend on the app stylesheet. */

import type { CSSProperties } from 'react';
// Relative on purpose: a crash page must render when the app's module graph is broken, so it may
// not reach through the `@/` alias. BuildingCat imports nothing at all.
import { BuildingCat } from '../components/ui/BuildingCat';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#18181b',
          color: '#f4f4f5',
          fontFamily:
            'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        }}
      >
        <main
          style={
            {
              maxWidth: '34rem',
              padding: '2rem',
              textAlign: 'center',
              // This page has no theme by design: it names the two colours the mascot asks for, so
              // the cat is warm here without a second drawing.
              '--color-card-bg': '#27272a',
              '--color-brand-500': '#d97757',
            } as CSSProperties
          }
        >
          <BuildingCat size={132} />
          <h1 style={{ margin: '0 0 0.75rem', fontSize: '1.5rem', lineHeight: 1.3 }}>
            The office panel could not finish loading.
          </h1>
          <p style={{ margin: '0 0 1.5rem', color: '#d4d4d8', lineHeight: 1.6 }}>
            Try again; if the screen still does not open, contact the office administrator.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              border: '1px solid #f4f4f5',
              borderRadius: '0.5rem',
              background: '#f4f4f5',
              color: '#18181b',
              cursor: 'pointer',
              font: 'inherit',
              fontWeight: 700,
              padding: '0.75rem 1rem',
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
