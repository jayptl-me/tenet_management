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
