'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { resolveDocumentTitle, SITE_TITLE } from '@/lib/route-titles';

const HOME_DOCUMENT_TITLE = resolveDocumentTitle('/');

function syncRouteTitle(pathname: string | null) {
  if (document.querySelector('title[data-error-title]')) {
    return;
  }
  const expectedTitle = resolveDocumentTitle(pathname);
  if (document.title !== expectedTitle) {
    document.title = expectedTitle;
  }
}

/**
 * Synchronizes `document.title` on every client-side route transition using the
 * shared route-title registry. Rendered as an earlier sibling of page children
 * in `AppProviders` so route-level titles apply immediately while page headers
 * can refine them once entity data loads.
 *
 * Also guards against Next.js streaming root metadata resetting `document.title`
 * back to the default home title after hydration on routes without server
 * `metadata` exports.
 */
export function DocumentTitleSync() {
  const pathname = usePathname();

  useEffect(() => {
    syncRouteTitle(pathname);

    if (!pathname || pathname === '/') {
      return;
    }

    const head = document.head;
    if (!head || typeof MutationObserver === 'undefined') {
      return;
    }

    const observer = new MutationObserver(() => {
      if (document.querySelector('title[data-error-title]')) {
        return;
      }
      if (document.title === HOME_DOCUMENT_TITLE || document.title === SITE_TITLE) {
        syncRouteTitle(pathname);
      }
    });

    observer.observe(head, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => observer.disconnect();
  }, [pathname]);

  return null;
}
