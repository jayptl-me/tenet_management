# Status Snapshot -- resume here

> Update this file every working turn. Top block = current state for a fresh agent with no chat history.
> Append-only log at the bottom. ASCII only, no emojis.
>
> **Accountability note (2026-12-02):** this file was stale from 2026-10-21 while the flow program ran.
> The session running on this project owns this book and must rewrite the resume block in the same
> pass as any state change. It is refreshed below.

## Resume here (updated 2026-12-02)

**Where the project is, as a product (not a row count):**

| Surface | State |
| --- | --- |
| Admin panel (Next.js) | About 78% of its flow matrix proven. Rooms, assets and guardians complete. Payments, invoices, electricity, tenants, visitors, leaves, attendance, complaints, notices and the Home modules are one or two edge states from complete. Audit logs, dashboard, export and settings are still near the start. |
| Resident portal, tenant (Flutter) | About 36%. Invoices and leaves work end to end. Home, payments and visitors are nearly there. Attendance, complaints, electricity, meals, notices, notifications, services, room, profile, laundry and washing machines are not walked yet. |
| Guardian | About 7%. Ward home, attendance and leaves barely started; privacy case not done. |
| Visitor desk | About 7%. Home, register, status barely started. |

**The working line and landings.** `dj/features` is the working line. Three landings have gone in this
run: the spine checkpoint, the Money-edge/People/Home checkpoint, and the portal visitor-cancellation
checkpoint. The lane branch is `agent/flow-e2e-20261201-v2`, rebased on `dj/features` after every
landing.

**How a landing is proven (Jay's ruling, 2026-12-02).** The cloud agent grades itself: a fresh clone
of the exact pushed sha, the full gate set (bun install --frozen-lockfile, typecheck, lint,
format:check, test, build; flutter analyze, flutter test), real exit lines, a committed receipt at
`docs/audit/receipts/<sha>.md`. No Fleet grade, no local compute box, nothing waits on mini-arm. A red
still blocks; a subset is never a pass.

**Other rulings in force.**
- No hard delete anywhere. Money records are voided/reversed; records with history (tenant, visitor,
  attendance, leave) are closed/archived. Every removal is audited.
- Free models only; no paid tier, no production write, no delete without Jay's named word.
- Videos are preferred where a walkthrough beats a still; stills stay the committed proof.
- Check other branches for the same work before starting a unit; do not duplicate another lane.

**Why a "green" row is not a "done" feature on its own.** A row is green only from a real walk plus a
light and a dark capture plus a real test count. The product map above is the read that matters.

**Watch-outs.**
- The admin ops modules (audit logs, dashboard, export, settings) look green on a few rows but are not
  built; do not read a high percentage as a finished product.
- The resident portal is the long pole: about half the matrix, and the least built.
- `main` is stale and now protected (PR required). It will be rebuilt from the working line when a
  deploy actually needs it; the old join was closed because it was 197 commits behind and red on a
  test-fixture password.
- CI is off on this repo (Jay's pause). The self-grade receipt is the gate.

**Open questions for Jay:** none.

---

## Log (append-only)

- 2026-12-02: status book refreshed after being stale since 2026-10-21. Product map recorded: admin
  ~78%, tenant portal ~36%, guardian ~7%, visitor desk ~7%. Three landings live on `dj/features`. The
  self-grade rule replaced Fleet grading. Deletion policy: no hard delete anywhere. The lane owns this
  book from now on, in the same pass as the work.
- 2026-10-21 (wave 4: the modules, in parallel): nine units ran at once with disjoint file sets, and the modules went through the standard one by one - payments, invoices, tenants, electricity, rooms, assets, services, visitors and leaves are rebuilt, and attendance, dashboard, floors, meals, menus, laundry, washing machines and guardians are in flight. Two units found defects outside their own pages: the date picker was delivering a change event where every caller expected a string, so a filter typed for a string wrote an object into the address bar and silently did not apply, and the audit trail could not be filtered by record id. Both are fixed. The type scale is finished across the pages and the components with a guard that reports zero failures and zero stale entries, and the display ramp turned out to be declared but never registered, so text-lg was rendering Tailwind's 18px while the file declared 17px - the declared scale was the one nobody saw. Two unused banners are deleted with their zero consumers.
- 2026-10-21 (wave 3: the module rebuilds): the payments module was rebuilt to the depth standard first (filters in the address bar, counts read for the same filtered set the table shows, an export that walks the pages the API clamps and reports both numbers, every payment linked to its tenant, room and invoice, a refused payment no longer indistinguishable from one never submitted), then the invoices module (the ledger filters live in the URL, the compose form's dead discount preset removed, a duplicate bill is a wall with the existing bill linked, the detail page can cancel from where the operator stands) and the tenants module (the roster shows each resident's dues from the server, the resident page renders the onboarding progression the product actually has, every office action sits in one place, checkout re-reads the server). Each module wrote its depth audit first, filled its contract, and recorded what it could not close - those sit in the contracts as open gaps rather than in prose.
- 2026-10-21 (wave 1 shipped): 25 commits on `agent/tenet-depth`, tree clean, every gate green on a box: lint 0/0, typecheck green, format clean, API 139/139, web unit green, e2e 9/9, both builds green, contracts 23/0/0, lifecycle 0 failures, audit pipeline 0 FAIL and 16/16, flutter analyze clean.
- 2026-09-29: Gate P approved; Phase 1 landed as 6 commits (theme, api, web, lint, mobile, docs) pushed; CI verified; plan updated; Phase 2 started.
- 2026-09-30 (Phase 2 close): First repo sync to compute-mini. Box test saga resolved; 79/79 exit 0. Phase 2 committed and pushed; CI verified.