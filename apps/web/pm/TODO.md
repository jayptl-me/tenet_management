# apps/web - Backlog

Real work items, derived from the state of the code on 2026-10-22. Every item names the files it
touches and what "done" means. All gates run on the build box, never on the Mac
(`~/.agents/OWNER.md` rule 23).

## T-01 Run the end to end suite against the real API

- Files: `apps/web/e2e/tenants.spec.ts`, `apps/web/e2e/auth.spec.ts`, `apps/web/e2e/realtime-sse.spec.ts`,
  `apps/web/e2e/session-persistence.spec.ts`, `apps/web/playwright.config.ts`.
- Why: every spec stubs the network with `page.route(...)`. The monorepo root book
  `pm/STATUS.md` lists "the end to end suite against a real API rather than stubs" as still to do.
  A stubbed suite cannot catch a wrong field name on the server.
- Done means: the tenant onboarding spec runs against the seeded API (`bun run seed` in
  `apps/api`) with no `page.route` stub for the flows it covers, the same spec fails when the API
  field changes, and the whole suite is green on the build box with the run logged.

## T-02 Give the four module roots without address bar state the same treatment

- Files: `apps/web/src/app/(admin)/audit-logs/page.tsx`, `apps/web/src/app/(admin)/notices/page.tsx`,
  `apps/web/src/app/(admin)/export/page.tsx`, `apps/web/src/app/(admin)/settings/page.tsx`,
  `apps/web/src/hooks/useUrlState.ts`.
- Why: `useUrlState` is imported by 19 module pages but not by these four (605, 279, 441 and 1401
  lines respectively). A filter that is not in the address bar cannot be linked, shared or cited, and
  a triage link lands on an unfiltered list.
- Done means: each of the four module root pages reads its filter, tab and sort from the address
  bar through `useUrlState`, a link with a query parameter lands filtered, and a link without one
  lands on the default set.

## T-03 Stop the production build from ignoring type errors

- Files: `apps/web/next.config.ts`.
- Why: `typescript.ignoreBuildErrors: true` means `next build` passes on code that does not
  typecheck. `AGENTS.md` says never suppress a finding. The separate `tsc --noEmit` gate covers
  the type signal, but the build that ships should not accept broken types.
- Done means: `ignoreBuildErrors` is removed, a deliberate type error makes `next build` fail on
  the build box (proved, then reverted), and the four gates in `AGENTS.md` are all green.

## T-04 Write the README for the admin app

- Files: `apps/web/README.md` (does not exist today).
- Why: there is no README in this directory. A new agent has to read `AGENTS.md`, `package.json`
  and the monorepo root books to learn how to run the four gates and which environment variables
  the app needs.
- Done means: the README states what the app is, the four gates from `AGENTS.md` with the exact
  commands, the environment variables from `.env.example`, the relation to `apps/api` and
  `packages/types`, and a pointer to the monorepo root `pm/STATUS.md` and `pm/DECISIONS.md`.

## T-05 Add unit tests for the URL state hook and the API envelope handling

- Files: `apps/web/src/hooks/useUrlState.ts`, `apps/web/src/lib/api.ts`, new test files beside
  them (the pattern is `src/lib/phone.test.ts` and `src/components/ui/Input.test.ts`).
- Why: `useUrlState` decides what the operator sees after a link is shared, and it has no test at
  all. `src/lib/api.ts` parses the API envelope and has no test. Both are load bearing.
- Done means: a failing test is written first for each, then the code passes it. The tests cover at
  least: a value outside the allowed list reads as the default, writing the default value takes
  the parameter out of the address bar, the other parameters of the URL are preserved, and a
  non JSON or HTML body from the API raises the right error.

## T-06 Declare the settings module in the contract set

- Files: `packages/types/src/contracts/settings.ts` (new), `packages/types/src/contracts/index.ts`,
  `packages/types/src/contracts/baseline.ts`, `scripts/audit/check-contracts.ts`.
- Why: there are 23 module contracts and 24 admin module directories. `settings` has no contract,
  and `packages/types/src/contracts/index.ts` says a module without a contract cannot be called
  rebuilt.
- Done means: either the settings module has a contract whose anchors resolve against the live
  code and `bun run check:contracts` passes, or the module is declared admin-only in the
  baseline with the reason, so the checker stops treating it as a gap.

## T-07 Reconcile the monorepo root book with the code

- Files: `pm/STATUS.md` at the monorepo root (not this directory).
- Why: the root book lists notices, notifications, enquiries, complaints, audit logs and export as
  modules that have not had the depth pass. Enquiries, complaints and notifications now read
  their filters from the address bar, so that list is partly stale. A stale list sends the next
  agent after work that is already done.
- Done means: the list in the root book matches what the code shows, each entry checked by reading
  the module's own `page.tsx`, and the log records the check.

## T-08 Establish and record a real gate run for this app

- Files: a dated gate log under `apps/web/` or the monorepo `docs/`, and `apps/web/pm/STATUS.md`.
- Why: the gates are named in `AGENTS.md` but nothing records that they ran for this app. The
  last local Playwright run left `test-results/.last-run.json` with `"status": "failed"` and an
  empty `failedTests` array, so the state of that run is unknown.
- Done means: the four gates plus `bun test src/` are run on the build box on the current commit,
  the real exit line of each is written down with its date, and `pm/STATUS.md` points at that log
  instead of leaving the state unknown.

## T-09 Prove the Input change handler by behaviour, not by reading the source

- Files: `apps/web/src/components/ui/Input.test.ts`, `apps/web/src/components/ui/Input.tsx`.
- Why: the test says outright that the change handler "cannot be proved without a DOM, which this
  runner does not have, so it is proved against the source". It asserts that the text
  `onChange={onChange}` appears in the file. A renamed prop, a wrapper that swallows the event or
  a handler that fires on the wrong element would all still pass that test.
- Done means: the handler is proved by firing it and seeing the call, in a runner that has a DOM
  or by rendering the component with a spy callback and invoking the prop the component passes
  down. The source-regex assertion is removed only after the behavioural one passes.

