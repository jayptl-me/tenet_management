# Agent Context -- Permanent Reference

> Load this file (and [README.md](../README.md)) at the start of multi-step work.
> Code is truth. Specs and audits can lag; re-verify against source before implementing.
> **No emojis** in code, commits, comments, or documentation.

**Last aligned:** 2026-07-12 (audit docs refreshed -- see docs/audit/LIVE_GAP_INVENTORY.md)

---

## 1. Product split (do not violate)

| Surface         | Codebase                           | Platforms                                      | Authenticated roles                   |
| --------------- | ---------------------------------- | ---------------------------------------------- | ------------------------------------- |
| Admin panel     | `apps/web` (Next.js 16 App Router) | Browser only                                   | `admin` only                          |
| Resident portal | `mobile/` (Flutter)                | **Flutter Web + iOS + Android** (one codebase) | `tenant`, `guardian`                  |
| Visitor desk    | `mobile/` visitor shell            | Same Flutter targets                           | Tenant-authenticated (not a JWT role) |
| API             | `apps/api` (Bun + Hono)            | Server                                         | All roles via JWT                     |

```
  Next.js apps/web  [admin only]
        |
        |  HTTP + SSE
        v
  apps/api  /api/v1/*  ---- MongoDB
        ^
        |  HTTP (Dio)
        |
  mobile/ Flutter  [ONE app]
     +-- web/      Flutter Web
     +-- ios/      iOS
     +-- android/  Android
```

### Hard rules

1. **Never** add tenant, guardian, or visitor App Router pages under `apps/web`.
2. **Never** import `apps/api` source from `apps/web` or Flutter. HTTP only.
3. Admin web login **rejects** non-admin; Flutter login **rejects** admin.
4. Resident UI work belongs in `mobile/lib/features/{tenant,guardian,visitor,auth}/`.
5. Admin UI work belongs in `apps/web/src/app/(admin)/` and shared `components/`.
6. API contract changes must keep admin + Flutter clients in mind.

---

## 2. Where to look first

| Need                              | Open                                                                                           |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| Onboarding, prerequisites, env    | [README.md](../README.md)                                                                      |
| Connectivity, CORS, auth, API map | [PORTAL_CONNECTIVITY.md](PORTAL_CONNECTIVITY.md)                                               |
| Live gap backlog                  | [audit/README.md](audit/README.md), [audit/LIVE_GAP_INVENTORY.md](audit/LIVE_GAP_INVENTORY.md) |
| Domain entities                   | [specs/README.md](specs/README.md)                                                             |
| Flutter setup                     | [mobile/README.md](../mobile/README.md)                                                        |
| Verification manifest             | [scripts/verify.ts](../scripts/verify.ts)                                                      |
| Deploy / env                      | [render.yaml](../render.yaml), `apps/api/.env.example`, `apps/web/.env.example`                |

---

## 3. Commands

### Root workspace scripts (Bun)

All 32 root scripts from `package.json`:

| Script                          | Purpose                                                                                  |
| ------------------------------- | ---------------------------------------------------------------------------------------- |
| `bun run dev`                   | Start `apps/api` and `apps/web` dev servers in parallel                                  |
| `bun run build`                 | Build all JS workspaces (`bun --filter '*' build`)                                       |
| `bun run lint`                  | Run workspace `oxlint --deny-warnings`                                                   |
| `bun run typecheck`             | Typecheck all JS workspaces (`bun --filter '*' typecheck`)                               |
| `bun run test`                  | Run unit tests across both `@pg/api` and `@pg/web` (alias for `bun run test:unit`)       |
| `bun run test:unit`             | Run `@pg/api` Vitest unit tests followed by `@pg/web` Bun unit tests                     |
| `bun run test:e2e`              | Run `@pg/web` Playwright end-to-end suite                                                |
| `bun run clean`                 | Remove build outputs across all JS workspaces                                            |
| `bun run format`                | Format repository files in place with Prettier                                           |
| `bun run format:check`          | Check repository formatting with Prettier                                                |
| `bun run check:contracts`       | Verify module contracts against live API routes and admin pages                          |
| `bun run check:layout`          | Audit admin layout frame consistency                                                     |
| `bun run check:type-scale`      | Audit admin type scale tokens and minimum font size floor                                |
| `bun run check:copy`            | Audit product copy rules across admin screens                                            |
| `bun run gen:lifecycle`         | Regenerate Dart lifecycle statuses from `packages/types/src/lifecycle.json`              |
| `bun run check:lifecycle`       | Verify generated Dart lifecycle matches `packages/types/src/lifecycle.json`              |
| `bun run seed`                  | Seed base admin account and default config in `@pg/api`                                  |
| `bun run seed:sample`           | Seed sample rooms, tenants, guardians, and operational records in `@pg/api`              |
| `bun run seed:dashboard`        | Seed dashboard telemetry data in `@pg/api`                                               |
| `bun run seo`                   | Generate SEO assets (`scripts/generate-seo-files.ts`)                                    |
| `bun run mobile:setup`          | Fetch Flutter packages (`cd mobile && flutter pub get`)                                  |
| `bun run check:archive-actions` | Verify archive-only screens use Archive copy rather than delete                          |
| `bun run check:theme-tokens`    | Audit admin theme CSS token parity                                                       |
| `bun run check:regex-escape`    | Verify API search routes escape user regex inputs via `buildSearchRegex`                 |
| `bun run check:onboarding`      | Audit active doc links, API/web `.env.example` templates, and root script documentation  |
| `bun run check:verify-parity`   | Verify `scripts/verify.ts`, `scripts/grade.sh`, and `.github/workflows/ci.yml` alignment |
| `bun run audit:visual`          | Run visual capture/audit CLI (`scripts/audit/cli.mjs`)                                   |
| `bun run verify`                | Run shared verification runner (`scripts/verify.ts`, defaults to `--ci`)                 |
| `bun run verify:fast`           | Run fast static gates (typecheck, lint, format, and all static audits)                   |
| `bun run verify:ci`             | Run every non-E2E CI gate locally                                                        |
| `bun run grade`                 | Run exact-SHA grading script (`scripts/grade.sh`)                                        |
| `bun run prepare`               | Install Husky git hooks                                                                  |

### Flutter resident portal

```bash
bun run mobile:setup
cd mobile

# Flutter Web
flutter run -d chrome --dart-define=API_BASE_URL=http://localhost:8000/api/v1

# iOS
flutter run -d ios --dart-define=API_BASE_URL=http://localhost:8000/api/v1

# Android emulator (API on host)
flutter run -d android --dart-define=API_BASE_URL=http://10.0.2.2:8000/api/v1

flutter analyze
flutter build web --dart-define=API_BASE_URL=https://api.example.com/api/v1
flutter build ios --dart-define=API_BASE_URL=https://api.example.com/api/v1
```

---

## 4. Connectivity summary

| Item                          | Value / location                                                |
| ----------------------------- | --------------------------------------------------------------- |
| API prefix                    | `/api/v1`                                                       |
| Admin base URL env            | `NEXT_PUBLIC_API_URL`                                           |
| Flutter base URL              | `API_BASE_URL` dart-define (`mobile/lib/core/config/env.dart`)  |
| CORS allowlist                | `apps/api/src/lib/cors-origins.ts`                              |
| Admin origin env              | `FRONTEND_URL`                                                  |
| Flutter Web origin env (prod) | `PORTAL_URL`                                                    |
| Extra origins                 | `CORS_EXTRA_ORIGINS` (comma-separated)                          |
| Dev CORS                      | Any `http://localhost:*` / `http://127.0.0.1:*` Origin allowed  |
| Auth                          | Bearer JWT; `POST /auth/login`, `/auth/refresh`, `GET /auth/me` |

Full detail: [PORTAL_CONNECTIVITY.md](PORTAL_CONNECTIVITY.md).

---

## 5. Flutter layout (resident portal)

```
mobile/lib/
  main.dart
  app.dart
  core/           config, network (Dio), router, storage, theme, models
  features/
    auth/         login; rejects admin
    tenant/       home, invoices, payments, visitors tab, complaints, meals, laundry, notices
    guardian/     ward, attendance
    visitor/      list, register, status (tenant-owned desk)
    shared/       shared widgets
```

Routing: `mobile/lib/core/router/app_router.dart` (go_router, role redirects).

---

## 6. Admin layout (Next.js)

```
apps/web/src/app/
  (admin)/        all CRUD modules (tenants, rooms, finance, ...)
  login/          admin only
  page.tsx        marketing landing (public)
  reset-password/
```

No `(tenant)` or `(guardian)` route groups.

---

## 7. Task routing for agents

| User request about...           | Work in                               | Do not touch for UI           |
| ------------------------------- | ------------------------------------- | ----------------------------- |
| Admin CRUD, settings, dashboard | `apps/web`, maybe `apps/api`          | `mobile/` UI                  |
| Tenant/guardian/visitor screens | `mobile/`                             | `apps/web` App Router         |
| Auth/CORS/API contracts         | `apps/api` (+ clients)                | --                            |
| Shared TS DTOs                  | `packages/types` then API + admin web | Flutter uses Dart models/HTTP |

After adding root scripts or env variables: update `docs/AGENT_CONTEXT.md`, `apps/api/.env.example`, or `apps/web/.env.example` and verify with `bun run check:onboarding`.

---

## 8. Quality gates

### JS monorepo

- `bun run verify:fast` (typecheck, lint, format:check, and all static audits including `check:onboarding` and `check:verify-parity`)
- `bun run typecheck`
- `bun run lint`
- `bun run format:check`
- Unit tests (runs both `@pg/api` and `@pg/web` unit tests): `bun run test` (or `bun run test:unit`)
- End-to-end tests: `bun run test:e2e`

### Flutter

- `cd mobile && flutter analyze`
- Manual smoke on Web and/or iOS when changing portal flows

### Definition of done

- No emojis introduced
- Portal boundaries respected
- Connectivity docs updated if CORS/env/auth changed
- Re-read target files before edit

---

## 9. Anti-patterns

| Mistake                                                              | Correct approach                             |
| -------------------------------------------------------------------- | -------------------------------------------- |
| Building tenant UI in Next.js                                        | Implement in `mobile/` (Web + iOS + Android) |
| Admin login accepting tenants                                        | Reject; point to Flutter                     |
| Hardcoding CORS to only FRONTEND_URL in prod with hosted Flutter web | Set `PORTAL_URL`                             |
| Importing Mongoose models into web/Flutter                           | HTTP + types/repositories only               |
| Trusting old audit P0 "missing portal" without checking `mobile/`    | Re-verify; Flutter portal exists             |
| Using emojis in docs or code                                         | ASCII only                                   |

---

## 10. Related tracked references

- [README.md](../README.md) -- root onboarding, prerequisites, and local setup
- [docs/README.md](README.md) -- documentation index
- [docs/PORTAL_CONNECTIVITY.md](PORTAL_CONNECTIVITY.md) -- client boundaries, auth, and CORS
- [docs/specs/README.md](specs/README.md) -- domain specifications
- [scripts/verify.ts](../scripts/verify.ts) -- canonical verification gate manifest
- [render.yaml](../render.yaml) -- deployment service definitions
