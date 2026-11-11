# apps/web - Status Snapshot

**Recorded 2026-10-22.** ASCII only. Update this file every working turn.

## What this is

`apps/web` is the admin web panel of the `tenet_pg_management` monorepo, published as the
workspace package `@pg/web`. It is a Next.js 16.3.4 App Router app in TypeScript with React
19.2.4, Tailwind 4, Radix UI, TanStack Query and Table, react-hook-form with zod, zustand for
the session, ky for HTTP and Playwright for the end to end suite. It renders the operator
surface of the product: 24 admin modules, a login page, a reset-password page and a public
landing page. It is a static client of the API in `apps/api`; it holds no database of its own.

## Current state

What exists, verified by reading the tree on 2026-10-22:

- 222 files under `src/`, 87 of them `page.tsx` route files (`find src -type f`, `find src/app -name "page.tsx"`).
- 24 admin module directories under `src/app/(admin)/`: assets, attendance, audit-logs, complaints,
  dashboard, electricity, enquiries, export, floors, guardians, invoices, laundry, leaves, meals,
  menus, notices, notifications, payments, rooms, services, settings, tenants, visitors,
  washing-machines.
- A shared component library in `src/components/ui` (78 files, including `Input.tsx`,
  `DataTable.tsx`, `DatePicker.tsx`, `StatCard.tsx`, `KpiHeader.tsx`) plus admin and landing sets.
- Shared client infrastructure in `src/hooks`: `useApiQuery.ts`, `useSSE.ts`, `useUrlState.ts`,
  `useSidebarBadges.ts`, `useTheme.ts`, `useUnsavedGuard.ts`.
- Gates named in `AGENTS.md`: `oxlint src/` (lint), `tsc --noEmit` (typecheck), `next build`
  (build), `playwright test` (e2e). Also `bun test src/` (unit) in `package.json`.
- Four unit test files: `src/components/ui/Input.test.ts`, `src/lib/errorParser.test.ts`,
  `src/lib/phone.test.ts`, `src/lib/sanitize-settings-payload.test.ts`.
- Four end to end spec files, 435 lines in total: `e2e/auth.spec.ts`, `e2e/tenants.spec.ts`,
  `e2e/realtime-sse.spec.ts`, `e2e/session-persistence.spec.ts`.

Git state:

- This directory has no git repository of its own. It lives inside the monorepo at
  `/Users/jay/Development/Projects/PersonalProjects/TenetPgManagement`, currently on branch
  `agent/tenet-depth` (`git branch --show-current`).
- The last commits that touched `apps/web` are `82cee67 feat(web): every admin module rebuilt to
  the depth standard`, `bfd93aa feat(web): the leaves module, rebuilt to the depth standard`,
  `0075490 feat(web): the visitors module, rebuilt to the depth standard`. The monorepo book
  `pm/STATUS.md` at the repo root records that this branch has 58 commits, was never pushed, and
  that Jay merges.
- The root monorepo already has books: `pm/STATUS.md` and `pm/DECISIONS.md` (decisions DR-1 to
  DR-12). Those cover the whole monorepo. This directory had no `pm/` directory before today.

## What is unfinished

Verified gaps, each read in the code:

1. The end to end suite never talks to the API. Every spec stubs the network with
   `page.route(...)`: see the header comment in `e2e/auth.spec.ts` and the two route stubs in
   `e2e/tenants.spec.ts`. The root book `pm/STATUS.md` lists "the end to end suite against a real
   API rather than stubs" as still to do.
2. Four module root pages do not read their state from the address bar. `useUrlState` is imported
   by 19 module pages (`grep -rl useUrlState src/app`), but not by
   `src/app/(admin)/audit-logs/page.tsx` (605 lines), `src/app/(admin)/notices/page.tsx` (279),
   `src/app/(admin)/export/page.tsx` (441) or `src/app/(admin)/settings/page.tsx` (1401).
3. The production build ignores type errors. `next.config.ts` sets
   `typescript.ignoreBuildErrors: true` with the comment "Typecheck is strictly enforced via
   `bun run typecheck` (tsc --noEmit)". So `next build` passes on code that does not typecheck.
4. There is no README for this app. `apps/web/README*` does not exist.
5. The `settings` module has no contract. `packages/types/src/contracts/` holds 23 module
   contracts; there is no `settings.ts`, while `packages/types/src/contracts/index.ts` says "A
   module without a contract cannot be called rebuilt".
6. The root book is partly stale. `pm/STATUS.md` at the repo root lists notices, notifications,
   enquiries, complaints, audit logs and export as modules that have not had the depth pass, but
   enquiries, complaints and notifications now read their filters from the address bar
   (`useUrlState` in each of their `page.tsx`). The remaining list needs a fresh read.
7. The last local Playwright run left `test-results/.last-run.json` with `"status": "failed"` and
   an empty `failedTests` array. That file is gitignored and it does not say what failed, so the
   state of the last local run is unknown.

## Watch-outs

- Never run the gates on the Mac. `AGENTS.md` and `~/.agents/OWNER.md` rule 23 forbid it. The
  canonical remote call is `ssh compute-mini '~/bin/<project>-exec <cmd>'`.
- `playwright.config.ts` starts a web server only when `CI` is set. A local `playwright test`
  needs something already serving on port 3000.
- The monorepo branch `agent/tenet-depth` is unpushed by design (root `pm/DECISIONS.md` DR-9).
  Jay merges.

Next: Run the end to end suite against the real API instead of stubs, starting with the tenant
onboarding flow in `e2e/tenants.spec.ts`, on the build box only.
