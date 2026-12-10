# AGENTS.md

> Root steering file for AI agents. ASCII only. No emojis in code, commits, or docs.

Load for multi-step work: **[docs/AGENT_CONTEXT.md](docs/AGENT_CONTEXT.md)** and **[docs/PORTAL_CONNECTIVITY.md](docs/PORTAL_CONNECTIVITY.md)**.

Code is truth. Specs and audits can lag; re-verify against source before implementing.

---

## Product split (non-negotiable)

| Surface         | Path       | Platforms                                 | Roles                              |
| --------------- | ---------- | ----------------------------------------- | ---------------------------------- |
| Admin panel     | `apps/web` | Browser (Next.js)                         | `admin` only                       |
| Resident portal | `mobile/`  | **Flutter Web + iOS + Android** (one app) | `tenant`, `guardian`, visitor desk |
| API             | `apps/api` | Server                                    | JWT for all roles                  |

```
  [Next.js apps/web]  ADMIN ONLY
         | HTTP + SSE
         v
  [apps/api /api/v1]
         ^
         | HTTP (Dio)
  [mobile/ Flutter ONE codebase]
     +-- web/      Flutter Web
     +-- ios/      iOS
     +-- android/  Android
```

Rules:

1. Next.js = admin only. Login rejects tenant/guardian. No resident App Router trees under `apps/web`.
2. Everyone else = Flutter `mobile/` (Web and iOS and Android). Do not re-add Next tenant/guardian routes.
3. Clients never import `apps/api` source. HTTP only.
4. CORS: admin origin + Flutter Web origins (`cors-origins.ts`). Native iOS/Android do not rely on CORS.
5. No emojis anywhere in the repo content agents write.

---

## Build and test commands

Use the unified project CLI (`bun run pg --help` or `bun run pg <command> --help` for full usage and `--dry-run` support). Legacy root `package.json` scripts remain available as compatibility aliases.

### Bun (API + admin web)

- `bun run pg dev` (`dev api` / `dev web`) -- API + Next admin
- `bun run pg build` (`build api` / `build web`) / `start <api|web>`
- `bun run pg typecheck` / `lint` / `format` / `format --check` / `clean` / `seo`
- `bun run pg test [unit|api|web|e2e|watch|all]`
- `bun run pg seed` / `seed --sample` / `seed dashboard`

### Flutter (resident portal)

- `bun run pg mobile setup` -- `flutter pub get` in `mobile/`
- `bun run pg mobile gen` -- codegen via `dart run build_runner`
- `bun run pg mobile analyze` -- `flutter analyze` in `mobile/`
- `bun run pg mobile run <web|ios|android>` (`--api-url <url>` to override `API_BASE_URL`; Android defaults to `http://10.0.2.2:8000/api/v1`)
- `bun run pg mobile build <web|ios|apk|appbundle>` (`--api-url <url>` optional)

### Audit gap pipeline (Python)

- `bun run pg audit sync` -- runs normalize, build, lint, reconcile in order
- `bun run pg audit <normalize|build|lint|reconcile|spotcheck>` (`--out-dir <path>` for spotcheck)

---

## Architecture map

| Path                          | Role                                           |
| ----------------------------- | ---------------------------------------------- |
| `apps/api/`                   | Bun + Hono + Mongoose. HTTP contracts.         |
| `apps/web/`                   | Next.js admin UI only.                         |
| `mobile/`                     | Flutter resident portal (Web + iOS + Android). |
| `packages/types/`             | Shared TS types for API + admin web.           |
| `docs/AGENT_CONTEXT.md`       | Full agent context load.                       |
| `docs/PORTAL_CONNECTIVITY.md` | Connectivity, CORS, auth, API map.             |
| `docs/audit/`                 | Gap backlog.                                   |
| `render.yaml`                 | Render deploy.                                 |

---

## Backend connectivity (quick)

| Concern          | Location                                                                        |
| ---------------- | ------------------------------------------------------------------------------- |
| Env              | `apps/api/src/lib/env.ts` -- `FRONTEND_URL`, `PORTAL_URL`, `CORS_EXTRA_ORIGINS` |
| CORS             | `apps/api/src/lib/cors-origins.ts`, wired in `apps/api/src/index.ts`            |
| Env template     | `apps/api/.env.example`                                                         |
| Flutter API base | `mobile/lib/core/config/env.dart` (`API_BASE_URL`)                              |
| Admin API base   | `NEXT_PUBLIC_API_URL` in apps/web                                               |
| Guide            | [docs/PORTAL_CONNECTIVITY.md](docs/PORTAL_CONNECTIVITY.md)                      |

When changing auth, CORS, or portal APIs: update API + env + render.yaml if needed + Flutter data layer + connectivity docs. Smoke health, admin login, Flutter tenant and guardian login (Web and/or iOS).

---

## Code style

1. Files/dirs kebab-case; React components PascalCase; hooks `use*`.
2. TypeScript strict; no `any`. Shared DTOs in `packages/types/`.
3. API: Zod in routes; logic in `apps/api/src/services/`.
4. Flutter: `mobile/lib/features/{auth,tenant,guardian,visitor}` + `mobile/lib/core/`.
5. Barrel exports for types/models.
6. Schema changes: defaults for backward compatibility.
7. No emojis.

---

## Critical rules

- Never direct-import API into web/Flutter.
- Re-read files immediately before editing.
- Feature flags may 403 portal routes (`guardianPortalEnabled`, `visitorManagementEnabled`, `laundryEnabled`, etc.).
- After file tree changes: update `.sixthrules/workflows/codebase-index.md` (and `.claude/rules` mirror).

---

## Task routing

| Topic                                | Primary work area               |
| ------------------------------------ | ------------------------------- |
| Admin CRUD / settings / dashboard UI | `apps/web`                      |
| Tenant / guardian / visitor UI       | `mobile/` only                  |
| API / CORS / auth                    | `apps/api` (+ clients)          |
| Shared TS contracts                  | `packages/types` then API + web |

---

## Workflows

`.sixthrules/workflows/` (mirrored under `.claude/rules/`):

- master.md
- codebase-index.md
- monorepo-boundaries.md
- automation-loop.md
- adaptive-research-protocol.md
- code-quality-verification-gates.md
- database-schema-protocol.md
- deployment-verification.md

---

## Definition of done (minimum)

1. Portal boundaries respected (admin Next / residents Flutter).
2. `bun run typecheck` and lint green for JS changes; `flutter analyze` for Flutter changes.
3. No emojis introduced.
4. Connectivity and agent docs updated when architecture or CORS changes.
5. After UI changes, run `bun run lint` and fix all `shadcn/*` errors (rules in `.oxlintrc.json`).

## Decision Gates — Two-Gate Law (adopted 2026-08-26, global across ~/Development)

1. GATE R — Research that feeds planning finalizes ONLY when Jay picks from named,
   distinct, production-grade options (official docs, live sites, shipped OSS, cited
   sources). Rejection means research MORE distinct/deeper sources; never re-serve
   the same options reworded.
2. GATE P — Implementation starts ONLY after a written plan citing finalized research
   AND Jay's explicit approval. No code edits, DB writes, deploys, builds, or messages
   sent on Jay's behalf before Gate P passes.

Read-only research and diagnostics are unrestricted. Full protocol: Hermes global
skill `option-rack-protocol`. Per-project decision registers log their own entries
(pm/DECISIONS.md where present); numbering is independent per project.
