# Contributing to Tenet PG Management

Thank you for your interest in contributing. This guide covers local setup, architecture boundaries, coding standards, and verification checks before opening a pull request.

## Prerequisites

- Bun `>= 1.3.0`
- MongoDB `7.x` (required for running the API and API integration tests)
- Flutter SDK with Dart `>= 3.5.0` (required for changes under `mobile/`)

## Portal Boundaries (Required)

Before writing code, confirm your change targets the right surface:

- **Admin panel (`apps/web`):** Next.js App Router for the `admin` role only. Do not add tenant, guardian, or visitor App Router pages under `apps/web`.
- **Resident portal (`mobile/`):** Single Flutter codebase shipping to Flutter Web, iOS, and Android for `tenant`, `guardian`, and tenant-authenticated visitor desk workflows.
- **Backend API (`apps/api`):** Bun + Hono REST and SSE server. Clients must talk to the API over HTTP only and never import `apps/api` source directly.
- **Shared contracts (`packages/types`):** Shared TypeScript DTOs used by `apps/api` and `apps/web`.

See [docs/PORTAL_CONNECTIVITY.md](docs/PORTAL_CONNECTIVITY.md) for CORS, authentication, and API contract details.

## Local Setup

1. Fork the repository and clone your fork:

   ```bash
   git clone https://github.com/<your-username>/tenet_management.git
   cd tenet_management
   ```

2. Install JavaScript/TypeScript dependencies:

   ```bash
   bun install
   ```

3. Copy environment templates:

   ```bash
   cp apps/api/.env.example apps/api/.env
   cp apps/web/.env.example apps/web/.env.local
   ```

4. Start MongoDB 7 and seed local data:

   ```bash
   bun run seed:sample
   ```

5. Run the API and admin web app:

   ```bash
   bun run dev
   ```

6. If working on the Flutter resident portal, install Flutter dependencies:

   ```bash
   bun run mobile:setup
   ```

## Branch and Pull Request Workflow

1. Create a descriptive branch from `main`:

   ```bash
   git checkout -b feat/your-change
   ```

2. Keep changes focused and small. If you update API auth, CORS, or response shapes used by the resident portal, update the corresponding Flutter data layer and [docs/PORTAL_CONNECTIVITY.md](docs/PORTAL_CONNECTIVITY.md).
3. Never commit `.env`, `.env.local`, credentials, or real secrets. `docs/CREDENTIALS.md` is intentionally ignored in `.gitignore`.
4. Run all relevant local verification checks before pushing.
5. Open a pull request against `main` using the repository PR template and complete the verification checklist.

## Coding Standards

- **ASCII and no emojis:** Documentation, code, comments, and commit messages must use plain ASCII characters and contain zero emojis.
- **Naming:** Use `kebab-case` for files and directories, `PascalCase` for React components, and `use*` for React hooks.
- **TypeScript:** Strict mode is enabled; avoid `any`. Put shared API/web DTOs in `packages/types/`.
- **Backend API:** Validate inputs with Zod in route handlers and keep business logic in `apps/api/src/services/`. Provide defaults for schema changes to preserve backward compatibility.
- **Admin UI:** Follow existing design tokens and fix any `shadcn/*` lint errors reported by `bun run lint`.
- **Flutter:** Organize code under `mobile/lib/features/{auth,tenant,guardian,visitor}` and `mobile/lib/core/`.

## Verification Commands

Run the checks that apply to your changes before opening a PR:

```bash
# TypeScript typecheck across all workspaces
bun run typecheck

# Linter (oxlint, including shadcn/* rules)
bun run lint

# Formatting check (Prettier)
bun run format:check

# API tests (requires MongoDB 7)
bun run test

# API + web unit tests
bun run test:unit

# Flutter static analysis (required for changes in mobile/)
cd mobile && flutter analyze
```

To auto-format files with Prettier:

```bash
bun run format
```

## Reporting Issues and Security Bugs

- For bugs and feature requests, use the GitHub issue templates under `.github/ISSUE_TEMPLATE/`.
- For security vulnerabilities, do **not** open a public issue. Follow the private reporting process in [SECURITY.md](SECURITY.md).

## Code of Conduct

Participation in this project is governed by the [Code of Conduct](CODE_OF_CONDUCT.md).
