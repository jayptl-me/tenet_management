# PG Management

Software for running a paying-guest house: rooms, residents, money, complaints, meals, laundry and visitors.

- `apps/web`: the office's admin site (Next.js)
- `apps/api`: the server
- `mobile`: the app for residents, guardians and the visitor desk (Flutter; phone and web)
- `packages/types`: types both sides share

## Run

Needs Bun.

```bash
bun install --frozen-lockfile
bun run dev
```

Set up the Flutter app with `mobile/README.md`.

## Check

```bash
bun run typecheck && bun run lint && bun run format:check && bun run test && bun run build
```

`docs/THEMING_ARCHITECTURE.md` stays here because a test reads it.

## Community

- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
- [Changelog](CHANGELOG.md)

## Licence

This repository is licensed under the **Sustainable Use License v1.0** (see [LICENSE.md](LICENSE.md)). Third-party fonts and packages keep their own licences (see [NOTICE](NOTICE)).

- **You may (free):** use, copy, and modify the software for your own internal business, personal, or non-commercial use, and share it free of charge for non-commercial purposes while keeping copyright and licence notices intact.
- **You may not:** sell the software, offer it as a paid/hosted service to others, or remove/obscure copyright and licence notices.
- **Commercial licensing & setup:** paid setup and maintenance are available on request through GitHub issues.

Proof that a clean change passes the checks.
