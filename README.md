# PG Management

Software for running a paying-guest house: rooms, residents, money, complaints, meals, laundry, and visitors.

- `apps/web`: the office's admin site (Next.js, `admin` role only)
- `apps/api`: the server (Bun + Hono + MongoDB/Mongoose)
- `mobile`: the app for residents, guardians, and the visitor desk (Flutter; phone and web)
- `packages/types`: types both sides share

## Prerequisites

- Bun `1.4.4` (pinned in `.bun-version`)
- Node.js `>=20.9` (for Next.js tooling)
- MongoDB (local instance or URI; unit tests use `mongodb-memory-server`)
- Flutter `3.50.1` (for `mobile/`)

## Environment setup

Copy the example templates and fill in local values. Never commit real `.env` files or secrets.

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

- `apps/api/.env.example` covers all 24 schema keys defined in `apps/api/src/lib/env.ts`.
- `apps/web/.env.example` covers all 6 non-standard web runtime and Playwright variables read in `apps/web`.

## Run

```bash
bun install --frozen-lockfile
bun run dev
```

Seed local sample data (optional):

```bash
bun run seed:sample
```

Set up the Flutter app with [mobile/README.md](mobile/README.md).

## Check

```bash
bun run typecheck && bun run lint && bun run format:check && bun run test && bun run build
```

Other useful gates:

```bash
bun run verify:fast      # Typecheck, lint, format check, and static audits
bun run check:onboarding # Onboarding docs and env template parity audit
bun run verify:ci        # Full non-E2E CI gate suite
```

`docs/THEMING_ARCHITECTURE.md` stays here because a test reads it.
