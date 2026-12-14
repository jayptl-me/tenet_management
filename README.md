# Tenet Management

Paying guest (PG) management platform for resident onboarding, room and bed allocation, invoicing, payments, electricity billing, maintenance, meals, laundry, visitors, and attendance.

## Product split

| Surface         | Path             | Stack                         | Roles                                      |
| --------------- | ---------------- | ----------------------------- | ------------------------------------------ |
| Admin panel     | `apps/web`       | Next.js 16 (App Router)       | `admin` only                               |
| API server      | `apps/api`       | Bun + Hono + MongoDB/Mongoose | All roles via JWT                          |
| Resident portal | `mobile/`        | Flutter (Web, iOS, Android)   | `tenant`, `guardian`, visitor desk         |
| Shared types    | `packages/types` | TypeScript DTOs and contracts | Shared by `apps/api`, `apps/web`, `mobile` |

Next.js (`apps/web`) is strictly for administrators. Tenant, guardian, and visitor screens live exclusively in `mobile/`.

## Prerequisites

- **Bun**: `1.4.4` (pinned in `.bun-version`)
- **Node.js**: `>=20.9` (required by Next.js 16 tooling)
- **MongoDB**: local instance or Atlas URI (API unit tests use `mongodb-memory-server`)
- **Flutter**: `3.50.1` (only required for `mobile/` development and tests)

## Environment setup

Copy the example templates and fill in local values. Never commit real `.env` files or secrets.

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

- `apps/api/.env.example` covers all 24 schema keys defined in `apps/api/src/lib/env.ts`.
- `apps/web/.env.example` covers all 6 non-standard web runtime and Playwright variables read in `apps/web`.
- For local development, `apps/api` allows any `http://localhost:*` and `http://127.0.0.1:*` origin so both the Next.js admin app and Flutter Web work without extra CORS configuration.

## Local development

Install workspace dependencies with the frozen lockfile:

```bash
bun install --frozen-lockfile
```

Start the API (`http://localhost:8000`) and admin web app (`http://localhost:3000`):

```bash
bun run dev
```

Seed local sample data (optional):

```bash
bun run seed:sample
```

Run the Flutter resident portal (Web, iOS, or Android):

```bash
bun run mobile:setup
cd mobile
flutter run -d chrome --dart-define=API_BASE_URL=http://localhost:8000/api/v1
```

## Verification and testing

```bash
bun run verify:fast      # Typecheck, lint, format check, and all static audits
bun run test             # Unit tests for both @pg/api and @pg/web
bun run test:e2e         # Playwright end-to-end suite for @pg/web
bun run check:onboarding # Doc links, env templates, and root script parity audit
bun run verify:ci        # Full non-E2E CI gate suite
```

## Documentation

- [Documentation Index](docs/README.md) -- entry point for architecture, specs, and guides
- [Agent Context](docs/AGENT_CONTEXT.md) -- workspace layout, all root scripts, and quality gates
- [Portal Connectivity](docs/PORTAL_CONNECTIVITY.md) -- admin vs Flutter connectivity, auth, and CORS
- [Domain Specifications](docs/specs/README.md) -- entity models and domain flows
- [Flutter Portal Guide](mobile/README.md) -- resident portal setup, targets, and routes
