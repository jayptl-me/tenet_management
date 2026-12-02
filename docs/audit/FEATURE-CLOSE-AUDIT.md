# Feature-close audit gate (Jay, 2 Dec 2026)

A feature is FINALIZED only when:

1. its flow rows are green and a receipt exists for the exact sha;
2. it is landed on dj/features;
3. an independent audit ran on that exact landed sha across every lane below;
4. every finding from every round is closed and a second clean round on the same sha proves it (CERTAIN). A new commit restarts round 1.

Only CERTAIN features count as done in any report. Everything else is partial.

## Sync precondition

No reviewer may audit a stale sha.

- The lane branch is 0 commits ahead of dj/features for the feature under audit; if ahead, land first.
- The receipt for the tip sha is committed in that same tree.
- The captures under audit are committed in that same sha. A capture from an earlier sha is not evidence.
- Devin rebases on the new dj/features tip before starting each unit, and every receipt names BASE-SHA (the dj/features tip rebased onto) and HEAD-SHA (the commit graded).
- Every audit report opens with REVIEWED-SHA and SOURCE. Missing either line, the report is void.

## Lanes (independent of the builder)

- Visual/UI/UX: every capture, light and dark — slop tells, accent count, hierarchy, type, numbers in mono, spacing, contrast, our own icons, no fixture data, no mostly-empty card.
- Flow completeness: empty, loading, error, permission denied, success, and every screen the journey needs. No dead end, no missing cancel or confirm.
- Code quality: correctness, edge cases, wiring, tests that bite.
- Backend/security: validation, tenancy and IDOR, money integrity, state machines, concurrency, pagination, indexes, idempotency, deletes become archives.
- Taste: Jay's core and docs/DESIGN.md — calm surfaces, one accent, one standout per screen.

## A round

1. Audit the landed sha, all lanes in parallel.
2. Findings become one ordered task list: blockers, majors, minors; each naming screen, file and exact change.
3. Fix on a new sha, re-grade, re-capture, land.
4. Re-audit the whole feature on the new sha, not only the fixed lines.
5. Repeat until a round is clean AND every earlier finding is shown closed. Then one more clean round on the same sha = CERTAIN.

## Sweeps

A cross-cutting change (theme system, design system, auth, money, navigation) invalidates earlier audits; re-audit every CERTAIN feature it touches.
