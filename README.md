# Tenet · PG Management

Tenet helps paying-guest accommodation operators manage rooms, residents and invoices in one office console. Residents, guardians and the visitor desk use a separate Flutter portal.

<img src="apps/web/public/images/gallery-room.jpg" width="640" alt="Shared bedroom in Tenet's web gallery">

| Start here                        | What is in the code                                                          |
| --------------------------------- | ---------------------------------------------------------------------------- |
| [Office console](apps/web)        | Next.js app for the operator.                                                |
| [API routes](apps/api/src/routes) | Rooms, tenants, invoices, payments, complaints, laundry, meals and visitors. |
| [Mobile portal](mobile/README.md) | Flutter targets for phones and the web; the portal talks to the API.         |
| [Shared types](packages/types)    | Contracts used by the web app and server.                                    |

## Run a development copy

With Bun installed, run these from the repository root on your development machine:

```sh
bun install --frozen-lockfile
bun run dev
```

The [root development script](package.json) starts the API and web console; it does **not** start a Flutter target. For that, follow the [mobile instructions](mobile/README.md), including the API address for your emulator or browser. Use synthetic resident and payment records.

```sh
bun run typecheck && bun run lint && bun run format:check && bun run test && bun run build
```

The presence of payment routes is not evidence of a live settlement or an approved production configuration.

## Licence and reporting

[LICENSE.md](LICENSE.md) distinguishes branches: **non-default branches are not licensed unless explicitly stated otherwise**. Covered code on the default branch is subject to the Sustainable Use License v1.0, not a blanket open-source grant. Third-party material keeps its own licences; see [NOTICE](NOTICE).

[Contributing](CONTRIBUTING.md) · [Private security reporting](SECURITY.md) · [Changelog](CHANGELOG.md)
