import type { NextConfig } from 'next';

function normalizeApiUrl(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) return 'http://localhost:8000/api/v1';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const withoutTrailingSlash = withScheme.replace(/\/+$/, '');
  return withoutTrailingSlash.endsWith('/api/v1')
    ? withoutTrailingSlash
    : `${withoutTrailingSlash}/api/v1`;
}

const nextConfig: NextConfig = {
  // Workspace package ships TypeScript source; transpile so runtime value
  // exports (e.g. STATUS_COLOR_MAP) resolve under Turbopack.
  transpilePackages: ['@pg/types'],
  env: {
    NEXT_PUBLIC_API_URL: normalizeApiUrl(process.env.NEXT_PUBLIC_API_URL),
  },
  typescript: {
    // Typecheck is strictly enforced via `bun run typecheck` (tsc --noEmit)
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
