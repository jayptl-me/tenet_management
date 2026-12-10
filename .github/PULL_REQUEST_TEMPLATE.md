## Summary

<!-- Describe what this pull request changes and why. Link related issues if applicable. -->

## Affected Surfaces

- [ ] Admin panel (`apps/web` -- Next.js, `admin` role only)
- [ ] Resident portal (`mobile/` -- Flutter Web, iOS, Android)
- [ ] Backend API (`apps/api` -- Bun + Hono + MongoDB)
- [ ] Shared types (`packages/types`)
- [ ] Documentation / tooling

## Portal Boundary Check

- [ ] No tenant, guardian, or visitor App Router routes were added under `apps/web`.
- [ ] No client (`apps/web` or `mobile/`) directly imports `apps/api` source code.
- [ ] If API auth, CORS, or response shapes changed, corresponding clients and `docs/PORTAL_CONNECTIVITY.md` were updated.

## Verification Checklist

- [ ] `bun run typecheck` passes (for JS/TS changes)
- [ ] `bun run lint` passes with zero errors, including `shadcn/*` rules (for JS/TS/UI changes)
- [ ] `bun run format:check` passes
- [ ] `bun run test` passes (for API changes)
- [ ] `cd mobile && flutter analyze` passes (for Flutter changes)
- [ ] All modified or added docs/code use ASCII characters and contain zero emojis
- [ ] No `.env` files, real secrets, or `docs/CREDENTIALS.md` are staged or committed
