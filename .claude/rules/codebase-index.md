# codebase-index.md

> Living codebase map for the paying guest management project.

## Directory Structure

```
+-- .github/
|   +-- workflows/
|       +-- ci.yml
+-- apps/
|   +-- api/
|   |   +-- src/
|   |   |   +-- __tests__/
|   |   |   +-- jobs/
|   |   |   +-- lib/          # env, cors-origins, db, jwt, ...
|   |   |   +-- middleware/
|   |   |   +-- models/
|   |   |   +-- routes/
|   |   |   +-- scripts/
|   |   |   +-- services/
|   |   |   +-- templates/
|   |   |   +-- index.ts
|   +-- web/                 # ADMIN ONLY Next.js app
|       +-- src/app/(admin)/
|       +-- src/components/
|       +-- src/hooks/
|       +-- src/lib/
|       +-- src/store/
+-- mobile/                  # Flutter portals (tenant/guardian/visitor)
|   +-- lib/
|   |   +-- core/            # config, network, router, theme, storage
|   |   +-- features/
|   |   |   +-- auth/
|   |   |   +-- tenant/
|   |   |   +-- guardian/
|   |   |   +-- visitor/
|   |   |   +-- shared/
|   |   +-- main.dart
|   +-- android/ ios/ web/
|   +-- pubspec.yaml
|   +-- README.md
+-- packages/
|   +-- types/
+-- docs/
|   +-- PORTAL_CONNECTIVITY.md
|   +-- TYPESCRIPT7.md         # TS 7 (native compiler) compliance policy
|   +-- audit/
|   +-- specs/
+-- package.json
+-- render.yaml
```

## Tech Stack Overview

| Project     | Runtime    | Framework / Library  | Database / ORM           | Type Sharing / Build   |
| ----------- | ---------- | -------------------- | ------------------------ | ---------------------- |
| `@pg/api`   | Bun        | Hono                 | MongoDB + Mongoose       | Workspace Type Link    |
| `@pg/web`   | Node/Bun   | Next.js (admin only) | None (REST + SSE Client) | Workspace Type Link    |
| `mobile`    | Flutter    | Riverpod + go_router | None (Dio REST client)   | HTTP only              |
| `@pg/types` | TypeScript | Node/Bun             | None                     | Workspace Shared Types |

## Sub-Project Paths and Purposes

### apps/api (Hono Backend)

| Path                                                                                                       | Purpose                                                                                                                             |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [apps/api/src/index.ts](../../apps/api/src/index.ts)                                                       | Server entrypoint, CORS, global middleware stack, route mounting                                                                    |
| [apps/api/src/lib/cors-origins.ts](../../apps/api/src/lib/cors-origins.ts)                                 | CORS allowlist for admin web + Flutter portal origins                                                                               |
| [apps/api/src/lib/env.ts](../../apps/api/src/lib/env.ts)                                                   | Env validation including FRONTEND_URL, PORTAL_URL, CORS_EXTRA_ORIGINS                                                               |
| [apps/api/src/routes/](../../apps/api/src/routes/)                                                         | Hono API route handlers (REST endpoints + SSE stream endpoint)                                                                      |
| [apps/api/src/models/](../../apps/api/src/models/)                                                         | Mongoose schemas and models definitions                                                                                             |
| [apps/api/src/services/](../../apps/api/src/services/)                                                     | Business logic, authentication, Cloudinary uploads, PDF generation, email templates                                                 |
| [apps/api/src/services/storage.service.ts](../../apps/api/src/services/storage.service.ts)                 | Cloudinary authenticated mode upload, 10m signed private URL generator, and KYC document cleanup                                    |
| [apps/api/src/templates/PoliceVerificationPdf.tsx](../../apps/api/src/templates/PoliceVerificationPdf.tsx) | Statutory Indian Police Tenant Verification Form PDF generator (Section 223 BNS) served by GET /tenants/:id/police-verification.pdf |
| [apps/api/src/templates/StatementPdf.tsx](../../apps/api/src/templates/StatementPdf.tsx)                   | Tenant Statement of Account PDF (stay period, invoices with balances, payments, totals) served by GET /tenants/:id/statement.pdf    |
| [apps/api/src/lib/write-audit-log.ts](../../apps/api/src/lib/write-audit-log.ts)                           | Shared AuditLog writer using closed action enum                                                                                     |
| [apps/api/src/lib/broadcast-badges.ts](../../apps/api/src/lib/broadcast-badges.ts)                         | Recompute admin badge counts and SSE `badges-update` broadcast                                                                      |
| [docs/audit/README.md](../../docs/audit/README.md)                                                         | Authoritative edit-page / FE-API gap matrix for agents                                                                              |
| [docs/audit/LIVE_GAP_INVENTORY.md](../../docs/audit/LIVE_GAP_INVENTORY.md)                                 | Authoritative live backlog and closed gap ledger                                                                                    |
| [docs/audit/features/](../../docs/audit/features/)                                                         | Comprehensive A-to-Z feature audit specifications across all 26 domains (35 files)                                                  |
| [apps/api/src/middleware/](../../apps/api/src/middleware/)                                                 | Request logging, auth validation, error handling, security headers                                                                  |
| [apps/api/src/jobs/](../../apps/api/src/jobs/)                                                             | Node-cron schedulers for daily updates and notifications                                                                            |
| [apps/api/src/scripts/seed.ts](../../apps/api/src/scripts/seed.ts)                                         | Database seeding script (accepts option --with-sample-data)                                                                         |
| [apps/api/src/scripts/seed-dashboard-telemetry.ts](../../apps/api/src/scripts/seed-dashboard-telemetry.ts) | Live-anchored telemetry seeder: 28 complaints, 84 meal ratings, 14 menus, 114 invoices, 110 payments                                |
| [apps/api/src/**tests**/](../../apps/api/src/__tests__/)                                                   | Unit and integration test suites using Vitest                                                                                       |

### apps/web (Next.js Admin Frontend -- admin role only)

| Path                                                                                                                                       | Purpose                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| [apps/web/src/app/](../../apps/web/src/app/)                                                                                               | Admin App Router only (no tenant/guardian portal routes)                                                               |
| [apps/web/src/components/](../../apps/web/src/components/)                                                                                 | Reusable Radix UI & styled Tailwind React components                                                                   |
| [apps/web/src/components/ui/FormPage.tsx](../../apps/web/src/components/ui/FormPage.tsx)                                                   | Shared shell for create/edit admin pages (header, loading, error)                                                      |
| [apps/web/src/components/ui/FormCard.tsx](../../apps/web/src/components/ui/FormCard.tsx)                                                   | Elevated form surface with optional footer actions                                                                     |
| [apps/web/src/components/ui/FormSection.tsx](../../apps/web/src/components/ui/FormSection.tsx)                                             | Multi-block form sections + FormGrid                                                                                   |
| [apps/web/src/components/ui/FormActions.tsx](../../apps/web/src/components/ui/FormActions.tsx)                                             | Standard Cancel/Save form footer                                                                                       |
| [apps/web/src/components/ui/ServiceDueBanner.tsx](../../apps/web/src/components/ui/ServiceDueBanner.tsx)                                   | Asset service-due alert banner (30 days window)                                                                        |
| [apps/web/src/components/ui/OccupancyRing.tsx](../../apps/web/src/components/ui/OccupancyRing.tsx)                                         | Animated SVG occupancy donut with auto tone thresholds                                                                 |
| [apps/web/src/components/ui/BedMiniGrid.tsx](../../apps/web/src/components/ui/BedMiniGrid.tsx)                                             | Bed occupancy pips with tooltips + compact occupancy bar                                                               |
| [apps/web/src/components/ui/FloorCard.tsx](../../apps/web/src/components/ui/FloorCard.tsx)                                                 | Rich floor card (occupancy bar, bed pips, potential rent, service-issue badge, actions)                                |
| [docs/audit/features/tenants-rooms_audit_pass1_20260908-192930.md](../../docs/audit/features/tenants-rooms_audit_pass1_20260908-192930.md) | Authoritative pass1 implementation spec for the floors/rooms/tenants module (supersedes per-module pass1 files)        |
| [docs/audit/features/tenants_audit_pass1_20260908-230000.md](../../docs/audit/features/tenants_audit_pass1_20260908-230000.md)             | Pass1 spec for tenant/guardian self-service info surfaces (PATCH /tenants/me/profile, Flutter profile + ward rebuilds) |
| [docs/audit/features/floors_audit_pass1_20260908-235500.md](../../docs/audit/features/floors_audit_pass1_20260908-235500.md)               | Authoritative pass1 implementation spec for floors module (executive edit workspace rebuild + elevation preview)       |
| [apps/web/src/components/ui/AmenityCountStepper.tsx](../../apps/web/src/components/ui/AmenityCountStepper.tsx)                             | Accessible +/- amenity count stepper with icon and bounds                                                              |
| [apps/web/src/components/ui/FloorStackPreview.tsx](../../apps/web/src/components/ui/FloorStackPreview.tsx)                                 | Building-elevation floor stack preview with duplicate-number conflict warning                                          |
| [apps/web/src/components/ui/Surface.tsx](../../apps/web/src/components/ui/Surface.tsx)                                                     | Token-driven elevated surfaces (card/nested/glass)                                                                     |
| [apps/web/src/components/ui/Checkbox.tsx](../../apps/web/src/components/ui/Checkbox.tsx)                                                   | Token-driven labeled checkbox control                                                                                  |
| [apps/web/src/components/ui/TenantStayCalendar.tsx](../../apps/web/src/components/ui/TenantStayCalendar.tsx)                               | Tenancy month calendar (stay range, activity dots, day detail) for tenant detail                                       |
| [apps/web/src/components/ui/AttendanceMonthCalendar.tsx](../../apps/web/src/components/ui/AttendanceMonthCalendar.tsx)                     | Attendance month calendar (per-day status colors, today ring, day select) for attendance list/detail                   |
| [apps/web/src/components/ui/AttendanceRangeFilter.tsx](../../apps/web/src/components/ui/AttendanceRangeFilter.tsx)                         | Attendance from/to range picker with Today/Last-7/This-month presets                                                   |
| [apps/web/src/components/ui/AttendanceDayDetail.tsx](../../apps/web/src/components/ui/AttendanceDayDetail.tsx)                             | Selected-day attendance records panel with View/Edit links                                                             |
| [apps/web/src/components/ui/VisitorLifecycleStepper.tsx](../../apps/web/src/components/ui/VisitorLifecycleStepper.tsx)                     | Visitor lifecycle stepper (Expected/Arrived/Departed + cancelled branch) for visitor detail                            |
| [apps/web/src/components/ui/VisitorGatePassCard.tsx](../../apps/web/src/components/ui/VisitorGatePassCard.tsx)                             | Printable gate pass card (passcode, host, copy + print) for visitor detail                                             |
| [apps/web/src/components/ui/LeaveLifecycleStepper.tsx](../../apps/web/src/components/ui/LeaveLifecycleStepper.tsx)                         | Leave lifecycle stepper (pending/approved + rejected/cancelled branch) for leave detail/review                         |
| [apps/web/src/components/ui/LeaveAttendanceImpact.tsx](../../apps/web/src/components/ui/LeaveAttendanceImpact.tsx)                         | Leave window attendance impact chips (per-day status, check-in preservation) for leave detail/review                   |
| [apps/web/src/components/admin/QuickResolveModal.tsx](../../apps/web/src/components/admin/QuickResolveModal.tsx)                           | Reusable fast one-click complaint resolution and dismissal modal (table rows, Kanban, detail view)                     |
| [apps/web/src/components/admin/QuickBedAssignModal.tsx](../../apps/web/src/components/admin/QuickBedAssignModal.tsx)                       | Reusable quick bed allocation modal for existing and transferring tenants from room details                            |
| [apps/web/src/components/ui/ComplaintCategoryMatrix.tsx](../../apps/web/src/components/ui/ComplaintCategoryMatrix.tsx)                     | Datadog APM ranked impact matrix replacing SVG donut chart with severity bars and one-click filtering                  |
| [apps/web/src/components/ui/MealFeedbackLedger.tsx](../../apps/web/src/components/ui/MealFeedbackLedger.tsx)                               | Toast POS meal quality console with smoothed satisfaction sparkline, target benchmark, and aspect tags                 |
| [apps/web/src/lib/photo-urls.ts](../../apps/web/src/lib/photo-urls.ts)                                                                     | Room photo-URL textarea parse + line validation helpers                                                                |
| [apps/web/src/lib/field-styles.ts](../../apps/web/src/lib/field-styles.ts)                                                                 | Shared field/control class fragments (theme-agnostic)                                                                  |
| [apps/web/src/hooks/](../../apps/web/src/hooks/)                                                                                           | Custom React hooks for global queries and mutations                                                                    |
| [apps/web/src/lib/](../../apps/web/src/lib/)                                                                                               | Ky HTTP client instances and API endpoint configurations                                                               |
| [apps/web/src/store/](../../apps/web/src/store/)                                                                                           | Zustand state stores (authentication, configurations, UI states)                                                       |
| [apps/web/src/themes/](../../apps/web/src/themes/)                                                                                         | Multi-preset design systems (saas, brutalist, neumorphic, soft-ui, custom) + light/dark full token coverage            |

### mobile (Flutter portals -- tenant / guardian / visitor)

| Path                                                                                                                             | Purpose                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| [mobile/lib/main.dart](../../mobile/lib/main.dart)                                                                               | Flutter entry                                                                                                   |
| [mobile/lib/core/](../../mobile/lib/core/)                                                                                       | Env, Dio client, CORS-facing base URL, router, theme, token storage                                             |
| [mobile/lib/features/auth/](../../mobile/lib/features/auth/)                                                                     | Login, session restore (rejects admin)                                                                          |
| [mobile/lib/features/tenant/](../../mobile/lib/features/tenant/)                                                                 | Tenant shell: invoices, payments, complaints, laundry, meals, notices, services, electricity, weekly menu, kyc  |
| [mobile/lib/features/tenant/presentation/my_room_screen.dart](../../mobile/lib/features/tenant/presentation/my_room_screen.dart) | Tenant My Room & Roommates screen: visual bed blueprint, roommate cards, in-room appliances, report-issue modal |
| [mobile/lib/features/guardian/](../../mobile/lib/features/guardian/)                                                             | Guardian shell: ward overview, dues, attendance, notices, profile/password change                               |
| [mobile/lib/features/visitor/](../../mobile/lib/features/visitor/)                                                               | Visitor desk (tenant-authenticated)                                                                             |
| [mobile/README.md](../../mobile/README.md)                                                                                       | Flutter setup and routes                                                                                        |
| [docs/PORTAL_CONNECTIVITY.md](../../docs/PORTAL_CONNECTIVITY.md)                                                                 | Multi-client connectivity + CORS                                                                                |

### packages/types (Shared Typings Workspace)

| Path                                                             | Purpose                                                                 |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [packages/types/src/index.ts](../../packages/types/src/index.ts) | Shared exports entrypoint mapping all entities                          |
| [packages/types/src/\*.ts](../../packages/types/src/)            | 26 separate type definition files (e.g. user, tenant, payment, invoice) |

## Key Cross-Cutting Concerns

| Concern             | Implementation Strategy                   | Locations                                                                                                                                                                                                         |
| ------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication      | JWT (Jose library) + Bcrypt credentials   | [apps/api/src/routes/auth.ts](../../apps/api/src/routes/auth.ts), [apps/api/src/middleware/auth.ts](../../apps/api/src/middleware/auth.ts); Flutter: [mobile/lib/features/auth/](../../mobile/lib/features/auth/) |
| CORS / multi-client | FRONTEND_URL + PORTAL_URL + dev localhost | [apps/api/src/lib/cors-origins.ts](../../apps/api/src/lib/cors-origins.ts), [docs/PORTAL_CONNECTIVITY.md](../../docs/PORTAL_CONNECTIVITY.md)                                                                      |
| Validation          | Zod schemas validator                     | [packages/types/src/](../../packages/types/src/), [apps/api/src/routes/](../../apps/api/src/routes/) (with `@hono/zod-validator`)                                                                                 |
| Real-time Updates   | Server-Sent Events (SSE) streams          | [apps/api/src/routes/sse.ts](../../apps/api/src/routes/sse.ts), [apps/web/src/hooks/useSSE.ts](../../apps/web/src/hooks/useSSE.ts)                                                                                |
| Background Jobs     | Cron schedulers                           | [apps/api/src/jobs/](../../apps/api/src/jobs/)                                                                                                                                                                    |
| Notifications       | Emails (Resend) and in-app updates        | [apps/api/src/services/email.ts](../../apps/api/src/services/email.ts), [apps/api/src/routes/notifications.ts](../../apps/api/src/routes/notifications.ts)                                                        |
| File Storage        | Cloudinary integrations                   | [apps/api/src/services/cloudinary.ts](../../apps/api/src/services/cloudinary.ts)                                                                                                                                  |

## Database Collections (MongoDB via Mongoose)

- `users`: Credentials, system roles (admin, manager, staff)
- `tenants`: PG tenant personal info, room allocations, active state
- `rooms`: Rooms configuration, capacity, current count, floor mapping
- `floors`: Floors list, names
- `payments`: Rental income history, payment methods, receipts
- `invoices`: Monthly bills generated automatically (rent, extras)
- `electricityBills`: Sub-meter reading trackers per room
- `complaints`: Maintenance issues raised, statuses, assignments
- `dailyMenus`: Food/meal schedules per day (breakfast, lunch, dinner)
- `mealFeedbacks`: Guest feedback scores on meals
- `laundrySlots`: Booking slots for washing machine usage
- `attendanceRecords`: Staff/tenant entry-exit logs
- `leaveApplications`: Absences reported by staff or tenants
- `visitors`: Daily visitor log entries
- `assets`: Inventories in rooms or common areas (TV, AC, Bed)
- `noticePosts`: Bulletins published by management
- `auditLogs`: Administrative operation trackers

## Update Protocol

This index must be updated immediately under any of the following circumstances:

- A file is created, deleted, renamed, or relocated.
- A new directory level is introduced inside `apps/` or `packages/`.
- Dependency libraries or build scripts are added to any `package.json`.
- A new Mongoose model/collection is introduced or deprecated.
- Update by following the rules in [codebase-index-update-protocol.md](../../.sixthrules/workflows/codebase-index-update-protocol.md).
