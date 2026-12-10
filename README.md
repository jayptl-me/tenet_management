# Tenet PG Management

A paying guest (PG) management system built to replace spreadsheets and paper records across tenant onboarding, rooms and beds, billing and payments, complaints, meals, laundry, visitors, notices, attendance, and settings.

## Architecture and Portal Split

This repository enforces a strict separation between the administrator web panel and the resident portal:

| Surface         | Path             | Tech Stack                           | Platforms                       | Roles                              |
| --------------- | ---------------- | ------------------------------------ | ------------------------------- | ---------------------------------- |
| Admin panel     | `apps/web`       | Next.js 16 (App Router) + React 19   | Browser only                    | `admin` only                       |
| Resident portal | `mobile/`        | Flutter (Riverpod + go_router + Dio) | Flutter Web, iOS, and Android   | `tenant`, `guardian`, visitor desk |
| Backend API     | `apps/api`       | Bun + Hono + Mongoose (MongoDB)      | Server (`/api/v1`)              | JWT authentication for all roles   |
| Shared types    | `packages/types` | TypeScript                           | Workspace package (`@pg/types`) | Shared DTOs for API and admin web  |

```text
  [Next.js apps/web]  (admin only)
         | HTTP + SSE
         v
  [apps/api /api/v1]  ---- MongoDB 7
         ^
         | HTTP (Dio)
  [mobile/ Flutter]   (one codebase)
     +-- web/         Flutter Web (resident browser portal)
     +-- ios/         iOS
     +-- android/     Android
```

Portal rules:

- `apps/web` is strictly for `admin` users. Non-admin logins are rejected, and resident App Router trees do not belong under `apps/web`.
- `mobile/` is the single Flutter codebase for `tenant`, `guardian`, and tenant-authenticated visitor desk workflows across Web, iOS, and Android.
- Clients communicate with `apps/api` over HTTP/SSE only and never import `apps/api` source directly.

## Monorepo Layout

```text
tenet_management/
+-- apps/
|   +-- api/            # Bun + Hono REST/SSE API and Mongoose models
|   +-- web/            # Next.js admin panel (admin role only)
+-- mobile/             # Flutter resident portal (Web + iOS + Android)
+-- packages/
|   +-- types/          # Shared TypeScript types (@pg/types)
+-- docs/               # Architecture, connectivity, domain specs, and audits
+-- scripts/            # Repository utility scripts
+-- render.yaml         # Render deployment blueprint
```

## Prerequisites

- [Bun](https://bun.sh/) `>= 1.3.0` (API, admin web, and workspace scripts)
- [MongoDB](https://www.mongodb.com/) `7.x` (local instance on port `27017` or a MongoDB connection URI)
- [Flutter SDK](https://docs.flutter.dev/get-started/install) with Dart SDK `>= 3.5.0` (only required for running or building `mobile/`)

## Quick Start (API + Admin Web)

### 1. Clone and install dependencies

```bash
git clone https://github.com/jayptl-me/tenet_management.git
cd tenet_management
bun install
```

### 2. Configure environment variables

Copy the environment templates for the API and admin web app:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Review `apps/api/.env` and ensure `MONGODB_URI` points to your running MongoDB 7 instance (default: `mongodb://localhost:27017/pg_management`). The default JWT secrets and admin seed values in `apps/api/.env.example` work out of the box for local development.

Review `apps/web/.env.local` if you need to customize `NEXT_PUBLIC_API_URL` (default: `http://localhost:8000/api/v1`), `NEXT_PUBLIC_TENANT_APP_URL`, or `NEXT_PUBLIC_PG_PHONE`.

### 3. Seed the database

Create the default admin account and `AppConfig` only:

```bash
bun run seed
```

Or seed the admin account plus sample floors, rooms, tenants, guardians, invoices, complaints, menus, notices, assets, and laundry slots:

```bash
bun run seed:sample
```

Default local credentials come from:

- **Admin account:** configured via `ADMIN_EMAIL` and `ADMIN_PASSWORD` in [`apps/api/.env.example`](apps/api/.env.example) (defaults to `admin@pgmanagement.local` / `Admin@123456`).
- **Sample tenant and guardian accounts:** created by `bun run seed:sample` in [`apps/api/src/scripts/seed.ts`](apps/api/src/scripts/seed.ts) (for example, `rahul@example.com` for a tenant and `rajesh.sharma@example.com` for a guardian, with local dev password `password123`).

### 4. Start the development servers

```bash
bun run dev
```

This starts both services concurrently:

- **Backend API:** `http://localhost:8000/api/v1` (health check: `http://localhost:8000/api/v1/health`)
- **Admin Web App:** `http://localhost:3000`

## Running the Flutter Resident Portal (`mobile/`)

Install Flutter packages from the repository root:

```bash
bun run mobile:setup
```

Run against the local API:

```bash
# Flutter Web (resident browser portal)
cd mobile && flutter run -d chrome --dart-define=API_BASE_URL=http://localhost:8000/api/v1

# iOS simulator
cd mobile && flutter run -d ios --dart-define=API_BASE_URL=http://localhost:8000/api/v1

# Android emulator (10.0.2.2 maps to host localhost)
cd mobile && flutter run -d android --dart-define=API_BASE_URL=http://10.0.2.2:8000/api/v1
```

In development, the API CORS middleware allows any `http://localhost:*` or `http://127.0.0.1:*` origin for Flutter Web. See [`mobile/README.md`](mobile/README.md) and [`docs/PORTAL_CONNECTIVITY.md`](docs/PORTAL_CONNECTIVITY.md) for production CORS and build instructions.

## Common Scripts

| Command                  | Description                                                    |
| ------------------------ | -------------------------------------------------------------- |
| `bun run dev`            | Start API (`apps/api`) and admin web (`apps/web`) concurrently |
| `bun run build`          | Build all Bun/TS workspace packages                            |
| `bun run typecheck`      | Run TypeScript type checking across all workspaces             |
| `bun run lint`           | Run oxlint across the repository                               |
| `bun run format`         | Format repository files with Prettier                          |
| `bun run format:check`   | Check Prettier formatting without modifying files              |
| `bun run test`           | Run API Vitest suite (`@pg/api`)                               |
| `bun run test:unit`      | Run API and web unit tests                                     |
| `bun run test:e2e`       | Run Playwright E2E tests in `apps/web`                         |
| `bun run seed`           | Seed admin account and default `AppConfig`                     |
| `bun run seed:sample`    | Seed admin account plus sample operational data                |
| `bun run seed:dashboard` | Seed dashboard telemetry data                                  |
| `bun run mobile:setup`   | Run `flutter pub get` in `mobile/`                             |
| `bun run mobile:gen`     | Run Dart `build_runner` code generation in `mobile/`           |
| `bun run clean`          | Clean build outputs across workspaces                          |

## Documentation

- [Documentation Index](docs/README.md) -- full map of project guides and domain specs
- [Portal Connectivity](docs/PORTAL_CONNECTIVITY.md) -- auth contract, CORS setup, feature flags, and portal API map
- [Flutter Resident Portal Guide](mobile/README.md) -- Flutter Web, iOS, and Android setup and routes
- [Domain Specs](docs/specs/README.md) -- core architecture, tenant lifecycle, rooms, finance, operations, and facilities
- [Theming Architecture](docs/THEMING_ARCHITECTURE.md) -- admin web design tokens
- [Product Specification](PRODUCT.md) -- product goals, user roles, and design principles

## Contributing and Community

- [Contributing Guide](CONTRIBUTING.md) -- setup, branch workflow, coding standards, and verification checks
- [Code of Conduct](CODE_OF_CONDUCT.md) -- community standards
- [Security Policy](SECURITY.md) -- private vulnerability reporting

## License

This project is licensed under the MIT License. See [`LICENSE`](LICENSE) for details.
