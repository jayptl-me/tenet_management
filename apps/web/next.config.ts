import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  typescript: {
    // Typecheck is strictly enforced via `bun run typecheck` (tsc --noEmit)
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
