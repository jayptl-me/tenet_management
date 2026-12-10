const GOOGLE_MAPS_EMBED_HOST = 'www.google.com';
const GOOGLE_MAPS_EMBED_PATH = '/maps/embed';
const IPV4_OR_NUMERIC_HOST_RE = /^[\d.]+$/;

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function isIpLiteralOrBlockedHost(rawHostname: string): boolean {
  const hostname = rawHostname.toLowerCase();
  if (!hostname) return true;

  if (hostname.startsWith('[') || hostname.endsWith(']') || hostname.includes(':')) {
    return true;
  }

  const normalized = hostname.endsWith('.') ? hostname.slice(0, -1) : hostname;
  if (!normalized || normalized.startsWith('.') || normalized.includes('..')) {
    return true;
  }

  if (IPV4_OR_NUMERIC_HOST_RE.test(normalized)) {
    return true;
  }

  if (!normalized.includes('.')) {
    return true;
  }

  if (
    normalized === 'localhost' ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.local') ||
    normalized.endsWith('.internal') ||
    normalized.endsWith('.localdomain')
  ) {
    return true;
  }

  return false;
}

function parseSafeHttpsUrl(value: string | undefined | null): URL | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || hasControlChars(trimmed)) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.username !== '' || parsed.password !== '') return null;
  if (isIpLiteralOrBlockedHost(parsed.hostname)) return null;

  return parsed;
}

/** Validates a public https: URL for external links rendered on the landing page. */
export function isSafePublicHttpsUrl(value: string | undefined | null): value is string {
  return parseSafeHttpsUrl(value) !== null;
}

/** Validates a Google Maps embed URL before rendering inside an iframe. */
export function isSafeGoogleMapsEmbedUrl(value: string | undefined | null): value is string {
  const parsed = parseSafeHttpsUrl(value);
  if (!parsed) return false;
  if (parsed.port !== '') return false;
  if (parsed.hostname.toLowerCase() !== GOOGLE_MAPS_EMBED_HOST) return false;
  return (
    parsed.pathname === GOOGLE_MAPS_EMBED_PATH ||
    parsed.pathname.startsWith(`${GOOGLE_MAPS_EMBED_PATH}/`)
  );
}
