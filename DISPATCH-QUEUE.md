# Dispatch queue — 2026-12-03 screen sweep

Items here are larger than a small reversible sweep fix. Each keeps its evidence path and source line.

| id | item | evidence | source | decision needed |
|---|---|---|---|---|
| DQ-001 | Tenant-visible visitor arrive/depart actions: the portal exposes visitor status but no resident self-service arrival/departure flow. Adding it changes the operating model because gate stamping is currently admin-controlled. | `/home/ubuntu/.agents/artifacts/tenet-pg-management/2026-12-03/screen-sweep-partial-ca07d74/portal/portal-tenant-tenant-visitors-light.png` | `mobile/lib/features/tenant/presentation/visitors_screen.dart`; admin stamping lives in `apps/web/src/app/(admin)/visitors/page.tsx` | Should residents be able to stamp arrival/departure, or should this stay an office/gate action? |
| DQ-002 | Product-wide numeric typography audit. Large money figures render in the reading face rather than a mono/truth face; this recurs across web and portal and needs a shared typography token rather than screen-by-screen patching. | `/home/ubuntu/.agents/artifacts/tenet-pg-management/2026-12-03/screen-sweep-partial-ca07d74/portal/portal-tenant-tenant-light.png` | `mobile/lib/features/tenant/presentation/home_screen.dart` around the outstanding-balance card; web uses page-local currency formatters throughout `apps/web/src/app/(admin)` | Pick the mono numeric token and whether every currency/date/count uses it or only truth figures. |
| DQ-003 | LineChart axis-label placement. Explicitly parked by Jay as A-007; not touched in this sweep. | dashboard capture in the same partial artifact directory | `apps/web/src/components/ui/LineChart.tsx` | Jay chooses headroom, measured gutter, labels off gridlines, or leave as-is. |
