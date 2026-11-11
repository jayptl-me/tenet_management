# web - AGENTS.md

Jay's law is `~/.agents/OWNER.md`, with `~/.agents/MACHINES.md` and `~/.agents/box-jobs.md`. It wins over this file.
This file holds only TenetPgManagement apps web facts: what is here, how to build and check it, its branches, and its risks.
UI acceptance, the Always list and the definition of done: `~/.agents/PROJECT-RULES.md`.

## Books

- Status snapshot: `pm/STATUS.md`
- Decisions register: `pm/DECISIONS.md`
- Backlog: `pm/TODO.md`
- A decision that is not in the decisions register did not happen.

## Gates

- Lint: `oxlint src/`
- Typecheck: `tsc --noEmit`
- Build: `next build`
- E2E: `playwright test`

## What this is

A Next.js and TypeScript project.

## Stack

- Next.js and TypeScript

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
