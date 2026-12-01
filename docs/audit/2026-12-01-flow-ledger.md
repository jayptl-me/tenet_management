# Flow ledger - 2026-12-01

Goal: build every feature flow on both surfaces end to end, walk every user flow, fix every small gap, retest, and prove light and dark with captures. Merge nothing.

Repo: `jayptl-me/tenet_management`. Base branch: `dj/features`. Lane branch: `agent/flow-e2e-20261201-v2`. Baseline sha: `cf52c38fa13138922092ef859eb59f876abb0b67`.

Method: one row is one feature x one flow x one state on one surface. A row starts RED until the running app was walked as the owning role, light and dark captures exist, and the automated proof for that area is recorded. OPEN is reserved for product decisions only.

Stop conditions: merge, GitHub write beyond pushing this lane branch, deletion, money, production change, no grade-capable box, product conflict, or the same row failing three times.

Never-touch list: main, staging, testing, merges, force-push, branch/file/data deletion, secrets and `.env` files, production writes, Render, payments and paid services, `.claude/`, `.sixthrules/`.

Prior evidence note: `docs/audit/2026-11-30-ui-flow-fixing-list.md` covered a subset of auth, dashboard, invoices, payments, tenants, attendance, leaves, visitors, complaints, rooms, settings and resident portal screens. Those captures are useful history but rows here stay RED until re-walked or covered by a new automated proof on this branch.

## Totals

Live counts are recomputed when rows change. Initial rows are RED because they are not yet proven on this branch.

## Rows

| Row | Vertical | Surface | Feature | Flow | State | Verdict | Evidence | Captures | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0001 | Money | admin-web | payments | list | empty | GREEN | Walked a no-match server-filtered ledger deep link; the empty state explains the asked view, keeps the search in the URL and offers Record Payment. Payments list walk: 5 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payments-list-empty-search-light.png`; `docs/audit/captures/2026-12-01/money-admin-payments-list-empty-search-dark.png` | none |
| 0002 | Money | admin-web | payments | list | loading | GREEN | Held the real local ledger response at the API boundary and captured the table skeleton before data arrived. Payments list walk: 5 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payments-list-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-payments-list-loading-dark.png` | none |
| 0003 | Money | admin-web | payments | list | error | GREEN | Walked a server failure; fixed the false empty table so the ledger now shows a retryable Payments could not be loaded error instead of No payments found. Payments list walk: 5 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payments-list-error-light.png`; `docs/audit/captures/2026-12-01/money-admin-payments-list-error-dark.png` | none |
| 0004 | Money | admin-web | payments | list | success | GREEN | Walked the populated ledger with server summary counts, status tabs, filters, row actions and invoice links. Payments list walk: 5 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payments-list-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-payments-list-success-dark.png` | none |
| 0005 | Money | admin-web | payments | list | partial | GREEN | Walked the shared URL `/payments?status=paid&method=cash`, reloaded it, and verified the same filtered subset and URL state survived. Payments list walk: 5 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payments-list-partial-filtered-light.png`; `docs/audit/captures/2026-12-01/money-admin-payments-list-partial-filtered-dark.png` | none |
| 0006 | Money | admin-web | payments | list | impossible | GREEN | Walked `/payments?method=bogus`; the impossible filter is sanitized to the unfiltered ledger instead of producing a false empty state. Payments list walk: 5 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payments-list-impossible-filter-light.png`; `docs/audit/captures/2026-12-01/money-admin-payments-list-impossible-filter-dark.png` | none |
| 0007 | Money | admin-web | payments | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0008 | Money | admin-web | payments | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0009 | Money | admin-web | payments | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0010 | Money | admin-web | payments | detail | success | GREEN | Walked a paid offline payment detail end to end; fixed the truth copy because office-recorded cash is verified when saved while resident UTR still needs admin verification. Playwright chromium: 7 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-detail-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-detail-dark.png` | none |
| 0011 | Money | admin-web | payments | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0012 | Money | admin-web | payments | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0013 | Money | admin-web | payments | create | empty | GREEN | Walked the empty Record Offline Payment form after fixing the shared FormCard footer; the footer stays in document order and no longer covers Audit & Remarks. Playwright chromium: 7 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-new-form-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-new-form-dark.png` | none |
| 0014 | Money | admin-web | payments | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0015 | Money | admin-web | payments | create | error | GREEN | Empty submit now shows required tenant, invoice and amount errors; before-fix overlap was reproduced at 53.25 px and the fixed footer/layout regression passed in Playwright chromium: 7 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-new-validation-error-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-new-validation-error-dark.png` | none |
| 0016 | Money | admin-web | payments | create | success | GREEN | Real admin walk selected Amit Kumar, INV-202606-003, accepted the server-filled amount, recorded the offline cash payment and landed on its paid detail. Capture walk assertions: 3 passed, 0 failed; Playwright chromium: 7 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-create-filled-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-create-filled-dark.png`; `docs/audit/captures/2026-12-01/money-admin-payment-create-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-create-success-dark.png` | none |
| 0017 | Money | admin-web | payments | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0018 | Money | admin-web | payments | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0019 | Money | admin-web | payments | edit | empty | N/A | An edit form addresses an existing server record; it has no empty-create state. Missing data is the error row. | none | none |
| 0020 | Money | admin-web | payments | edit | loading | GREEN | Real edit load was delayed at the local API boundary and captured while the form skeleton was still waiting on the server. Payment edit capture assertions: 3 passed, 0 failed; Playwright chromium: 10 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-edit-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-edit-loading-dark.png` | none |
| 0021 | Money | admin-web | payments | edit | error | GREEN | Walked a missing payment id; fixed the error state so it no longer renders an enabled empty edit form, then recaptured the server-error surface. Payment edit capture assertions: 3 passed, 0 failed; Playwright chromium: 10 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-edit-error-missing-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-edit-error-missing-dark.png` | none |
| 0022 | Money | admin-web | payments | edit | success | GREEN | Real admin walk edited only notes on a pending payment obligation, saved, returned to detail and found the server-written note there. Payment edit capture assertions: 3 passed, 0 failed; Playwright chromium: 10 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-edit-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-edit-success-dark.png` | none |
| 0023 | Money | admin-web | payments | edit | partial | GREEN | Walked the dirty edit state before save: note entered, server write not yet made, unsaved-changes warning visible. Payment edit capture assertions: 3 passed, 0 failed; Playwright chromium: 10 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-edit-partial-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-edit-partial-dark.png` | none |
| 0024 | Money | admin-web | payments | edit | impossible | GREEN | Walked a paid payment edit; fixed the locked state so it shows the server-recorded paid status instead of a false pending select and removed client-projected balance/warning copy. Payment edit capture assertions: 3 passed, 0 failed; Playwright chromium: 10 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-edit-before-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-edit-before-dark.png`; `docs/audit/captures/2026-12-01/money-admin-payment-edit-impossible-paid-locked-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-edit-impossible-paid-locked-dark.png` | none |
| 0025 | Money | admin-web | payments | cancel | empty | N/A | Void/cancel acts on an existing payment; it has no empty-create state. | none | none |
| 0026 | Money | admin-web | payments | cancel | loading | GREEN | Real void write was delayed at the local API boundary and the app confirmation modal showed its loading state. Void walk: 3 passed, 0 failed; Playwright chromium: 11 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-void-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-void-loading-dark.png` | none |
| 0027 | Money | admin-web | payments | cancel | error | GREEN | A server refusal was walked through the same void confirmation and surfaced as an error without a false success. Void walk: 3 passed, 0 failed; Playwright chromium: 11 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-void-error-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-void-error-dark.png` | none |
| 0028 | Money | admin-web | payments | cancel | success | GREEN | Real admin walk voided a paid cash payment through the app confirmation; server status became cancelled and the invoice/tenant balance returned to owed. Void walk: 3 passed, 0 failed; Playwright chromium: 11 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-void-before-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-void-before-dark.png`; `docs/audit/captures/2026-12-01/money-admin-payment-void-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-void-success-dark.png` | none |
| 0029 | Money | admin-web | payments | cancel | partial | GREEN | The pre-write confirmation state was walked and captured after replacing native browser confirm with an accessible app modal; Escape closes it. Void walk: 3 passed, 0 failed; Playwright chromium: 11 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-void-confirm-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-void-confirm-dark.png` | none |
| 0030 | Money | admin-web | payments | cancel | impossible | GREEN | After voiding, the cancelled payment no longer offers Void payment, so a second destructive write cannot be started from the detail page. Void walk: 3 passed, 0 failed; Playwright chromium: 11 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-void-impossible-cancelled-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-void-impossible-cancelled-dark.png` | none |
| 0031 | Money | admin-web | payments | retire-delete | empty | N/A | Delete acts on an existing payment row; it has no empty-create state. | none | none |
| 0032 | Money | admin-web | payments | retire-delete | loading | GREEN | Walked the delete confirmation with the DELETE write held inside the browser boundary, so the loading state was captured without any server deletion. Payment delete walk: 4 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-delete-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-delete-loading-dark.png` | none |
| 0033 | Money | admin-web | payments | retire-delete | error | GREEN | Walked a server refusal through the delete confirmation; the error is visible and no false deletion success appears. Payment delete walk: 4 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-delete-error-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-delete-error-dark.png` | none |
| 0034 | Money | admin-web | payments | retire-delete | success | OPEN | Not walked because success requires deleting data and the hard line says deletes wait for Jay. The UI/API also leave the money policy unresolved for direct deletion of non-paid payment records. Payment delete non-destructive walk: 4 passed, 0 failed. | pending | OPEN-002 |
| 0035 | Money | admin-web | payments | retire-delete | partial | GREEN | Walked the pre-write delete confirmation on a cancelled non-paid payment; the consequence copy is visible before any destructive write. Payment delete walk: 4 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-delete-confirm-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-delete-confirm-dark.png` | OPEN-002 |
| 0036 | Money | admin-web | payments | retire-delete | impossible | GREEN | Walked the paid ledger view; paid payments do not offer direct delete because verified money must be voided instead. Payment delete walk: 4 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-delete-impossible-paid-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-delete-impossible-paid-dark.png` | none |
| 0037 | Money | admin-web | payments | cross-link | empty | N/A | Cross-links act on an existing payment detail; there is no empty-create state for the linkage itself. | none | none |
| 0038 | Money | admin-web | payments | cross-link | loading | GREEN | Held the real payment-detail response and captured the detail shell before tenant/invoice links could act. Payment cross-link walk: 5 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-loading-dark.png` | none |
| 0039 | Money | admin-web | payments | cross-link | error | GREEN | Walked a missing payment id and captured an error surface rather than a blank or false payment detail. Payment cross-link walk: 5 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-error-missing-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-error-missing-dark.png` | none |
| 0040 | Money | admin-web | payments | cross-link | success | GREEN | Walked payment detail into its linked invoice detail and linked tenant detail through the real anchor controls. Payment cross-link walk: 5 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-success-dark.png`; `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-invoice-target-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-invoice-target-dark.png`; `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-tenant-target-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-tenant-target-dark.png` | none |
| 0041 | Money | admin-web | payments | cross-link | partial | GREEN | Walked the multi-target chain payment to invoice, back to payment, then payment to tenant; browser back landed on the payment context before the second cross-link. Payment cross-link walk: 5 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-invoice-target-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-invoice-target-dark.png`; `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-tenant-target-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-tenant-target-dark.png` | none |
| 0042 | Money | admin-web | payments | cross-link | impossible | GREEN | Walked a followed invoice link whose target was refused as missing; the target surface showed the missing-invoice error instead of payment data masquerading as an invoice. Payment cross-link walk: 5 passed, 0 failed; Playwright chromium: 12 passed. | `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-impossible-target-light.png`; `docs/audit/captures/2026-12-01/money-admin-payment-crosslink-impossible-target-dark.png` | none |
| 0043 | Money | admin-web | invoices | list | empty | GREEN | Walked a no-match server-filtered invoice ledger deep link; the empty state names the filtered view, keeps the search in the URL and offers filter recovery. Invoices list walk: 5 passed, 0 failed; Playwright chromium: 13 passed. | `docs/audit/captures/2026-12-01/money-admin-invoices-list-empty-search-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoices-list-empty-search-dark.png` | none |
| 0044 | Money | admin-web | invoices | list | loading | GREEN | Held the real local invoice ledger response at the API boundary and captured the table skeleton before data arrived. Invoices list walk: 5 passed, 0 failed; Playwright chromium: 13 passed. | `docs/audit/captures/2026-12-01/money-admin-invoices-list-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoices-list-loading-dark.png` | none |
| 0045 | Money | admin-web | invoices | list | error | GREEN | Walked a server failure; fixed the false empty ledger so invoices now show a retryable Invoices could not be loaded error instead of No invoices yet. Invoices list walk: 5 passed, 0 failed; Playwright chromium: 13 passed. | `docs/audit/captures/2026-12-01/money-admin-invoices-list-error-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoices-list-error-dark.png` | none |
| 0046 | Money | admin-web | invoices | list | success | GREEN | Walked the populated invoice ledger with server summary cards, aging, trend, status tabs, filters, row actions and invoice links. Invoices list walk: 5 passed, 0 failed; Playwright chromium: 13 passed. | `docs/audit/captures/2026-12-01/money-admin-invoices-list-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoices-list-success-dark.png` | none |
| 0047 | Money | admin-web | invoices | list | partial | GREEN | Walked the shared URL `/invoices?status=paid&month=2026-06`, reloaded it, and verified the same filtered subset and URL state survived. Invoices list walk: 5 passed, 0 failed; Playwright chromium: 13 passed. | `docs/audit/captures/2026-12-01/money-admin-invoices-list-partial-filtered-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoices-list-partial-filtered-dark.png` | none |
| 0048 | Money | admin-web | invoices | list | impossible | GREEN | Walked `/invoices?month=bogus`; the impossible month is not sent as a filter and does not produce a false empty ledger. Invoices list walk: 5 passed, 0 failed; Playwright chromium: 13 passed. | `docs/audit/captures/2026-12-01/money-admin-invoices-list-impossible-filter-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoices-list-impossible-filter-dark.png` | none |
| 0049 | Money | admin-web | invoices | detail | empty | N/A | An invoice detail route identifies one server invoice; it has no meaningful empty collection state separate from the missing/error state in row 0051. | not applicable | none |
| 0050 | Money | admin-web | invoices | detail | loading | GREEN | Held the real invoice detail response and captured the designed skeleton before server data arrived. Invoice detail walk: 5 passed, 0 failed; Playwright chromium: 14 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-detail-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-detail-loading-dark.png` | none |
| 0051 | Money | admin-web | invoices | detail | error | GREEN | Walked a missing invoice id; the detail route shows an error surface and does not render blank money or enabled actions. Invoice detail walk: 5 passed, 0 failed; Playwright chromium: 14 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-detail-error-missing-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-detail-error-missing-dark.png` | none |
| 0052 | Money | admin-web | invoices | detail | success | GREEN | Walked the populated invoice detail: server money cards, lifecycle, tenant and resident dues context, line items, payment progress and action controls render together. Invoice detail walk: 5 passed, 0 failed; Playwright chromium: 14 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-detail-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-detail-success-dark.png` | none |
| 0053 | Money | admin-web | invoices | detail | partial | GREEN | Walked a real partial invoice created through Record Payment; the server re-read shows partial lifecycle, percent paid, remaining balance, the payment form and the server-issued receipt. Fixed the payment modal so it no longer projects a client-side post-payment balance. Invoice detail walk: 5 passed, 0 failed; Playwright chromium: 14 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-detail-partial-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-detail-partial-dark.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-detail-partial-record-form-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-detail-partial-record-form-dark.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-detail-partial-receipt-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-detail-partial-receipt-dark.png` | none |
| 0054 | Money | admin-web | invoices | detail | impossible | GREEN | Walked a settled paid invoice; Record Payment and Cancel invoice are not offered while the server-paid record, zero balance and payment history remain visible. Invoice detail walk: 5 passed, 0 failed; Playwright chromium: 14 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-detail-impossible-paid-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-detail-impossible-paid-dark.png` | none |
| 0055 | Money | admin-web | invoices | create | empty | GREEN | Walked the empty Compose Invoice form after making the submit control live; the user now receives validation instead of a dead disabled button. Playwright chromium: 7 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-new-form-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-new-form-dark.png` | none |
| 0056 | Money | admin-web | invoices | create | loading | GREEN | Real submit loading was captured by delaying the local API write; the Issue Invoice control disables and spins while the server write is in flight. Capture walk assertions: 5 passed, 0 failed; Playwright chromium: 7 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-create-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-create-loading-dark.png` | none |
| 0057 | Money | admin-web | invoices | create | error | GREEN | Empty submit is enabled and shows the target-tenant validation error; Playwright chromium: 7 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-new-validation-error-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-new-validation-error-dark.png` | none |
| 0058 | Money | admin-web | invoices | create | success | GREEN | Real admin walk selected Vikram Rao for 2026-12, used the server-seeded rent line, issued the invoice and landed on the created draft detail after fixing the missing `id` navigation fallback. Also fixed the draft-truth copy, fragmented inline copy and squeezed summary amount. Capture walk assertions: 3 passed, 0 failed; Playwright chromium: 7 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-create-filled-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-create-filled-dark.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-create-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-create-success-dark.png` | OPEN-001 |
| 0059 | Money | admin-web | invoices | create | partial | GREEN | The partially filled form was walked before submission: resident selected, billing month entered, server-seeded rent line present, no write yet. Capture walk assertions: 5 passed, 0 failed; Playwright chromium: 7 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-create-filled-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-create-filled-dark.png` | none |
| 0060 | Money | admin-web | invoices | create | impossible | GREEN | The impossible duplicate was walked by reusing Sneha Patel for 2026-12 after the server created that invoice; the form blocks a second write and links the existing draft. Capture walk assertions: 5 passed, 0 failed; Playwright chromium: 7 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-create-impossible-duplicate-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-create-impossible-duplicate-dark.png` | none |
| 0061 | Money | admin-web | invoices | edit | empty | N/A | An edit form is loaded for one existing invoice; it has no empty collection state separate from the missing/error state in row 0063. | not applicable | none |
| 0062 | Money | admin-web | invoices | edit | loading | GREEN | Held the real invoice edit response and captured the form skeleton before server data arrived. Invoice edit walk: 6 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-edit-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-edit-loading-dark.png` | none |
| 0063 | Money | admin-web | invoices | edit | error | GREEN | Walked a missing invoice id; fixed the defect where an enabled default edit form rendered under the error, and verified the error surface has no editable money form or save control. Invoice edit walk: 6 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-edit-error-missing-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-edit-error-missing-dark.png` | none |
| 0064 | Money | admin-web | invoices | edit | success | GREEN | Walked a real sent-invoice edit: changed other charges through the form, saved, landed back on detail and re-read the server value. Also removed client-projected totals/balances so the page reports only current server money. Invoice edit walk: 6 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-edit-success-form-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-edit-success-form-dark.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-edit-success-detail-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-edit-success-detail-dark.png` | none |
| 0065 | Money | admin-web | invoices | edit | partial | GREEN | Walked a partially paid invoice edit: the payment-driven notice renders, the manual invoice status control is absent, and the dirty-form capture was taken before any save. Invoice edit walk: 6 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-edit-partial-payment-driven-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-edit-partial-payment-driven-dark.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-edit-partial-dirty-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-edit-partial-dirty-dark.png` | none |
| 0066 | Money | admin-web | invoices | edit | impossible | GREEN | Walked a paid invoice edit; the locked notice renders, money inputs are disabled and no Save Changes control is offered. Invoice edit walk: 6 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-edit-impossible-paid-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-edit-impossible-paid-dark.png` | none |
| 0067 | Money | admin-web | invoices | cancel | empty | N/A | Cancel is a single-invoice action; it has no empty collection state. | not applicable | none |
| 0068 | Money | admin-web | invoices | cancel | loading | GREEN | Held the real cancellation write after confirmation and captured the modal while the server request was in flight. Invoice cancel walk: 5 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-cancel-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-cancel-loading-dark.png` | none |
| 0069 | Money | admin-web | invoices | cancel | error | GREEN | Walked cancellation of an invoice still carrying a server balance; the server refusal is shown on the detail page and the invoice is not cancelled. Invoice cancel walk: 5 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-cancel-error-balance-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-cancel-error-balance-dark.png` | none |
| 0070 | Money | admin-web | invoices | cancel | success | GREEN | Walked a real zero-balance local invoice through the cancel confirmation; the server re-read reports status cancelled and the detail shows the cancellation receipt copy. Invoice cancel walk: 5 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-cancel-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-cancel-success-dark.png` | none |
| 0071 | Money | admin-web | invoices | cancel | partial | GREEN | Walked the intermediate confirmation modal before any write; it names the consequence and the server balance guard, and Escape closes it without writing. Invoice cancel walk: 5 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-cancel-partial-confirm-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-cancel-partial-confirm-dark.png` | none |
| 0072 | Money | admin-web | invoices | cancel | impossible | GREEN | Walked a paid invoice; no Cancel invoice control is offered because settled money cannot be cancelled from the invoice detail. Invoice cancel walk: 5 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-cancel-impossible-paid-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-cancel-impossible-paid-dark.png` | none |
| 0073 | Money | admin-web | invoices | retire-delete | empty | N/A | Invoice delete is a row action on an existing invoice; it has no empty collection state. | not applicable | none |
| 0074 | Money | admin-web | invoices | retire-delete | loading | GREEN | Walked the delete confirmation with the DELETE write held inside the browser boundary, capturing loading without any server deletion. Invoice delete walk: 4 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-delete-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-delete-loading-dark.png` | none |
| 0075 | Money | admin-web | invoices | retire-delete | error | GREEN | Walked a server refusal through the delete confirmation; the error is visible and no false deletion success appears. Invoice delete walk: 4 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-delete-error-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-delete-error-dark.png` | none |
| 0076 | Money | admin-web | invoices | retire-delete | success | OPEN | Not walked because success requires deleting invoice data and the hard line says deletes wait for Jay. Invoice delete non-destructive walk: 4 passed, 0 failed. | pending | OPEN-003 |
| 0077 | Money | admin-web | invoices | retire-delete | partial | GREEN | Walked the pre-write delete confirmation on a sent local invoice; the consequence copy is visible before any destructive write. Invoice delete walk: 4 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-delete-confirm-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-delete-confirm-dark.png` | OPEN-003 |
| 0078 | Money | admin-web | invoices | retire-delete | impossible | GREEN | Walked the paid invoice ledger view; paid invoices do not offer direct delete because accounting records cannot be purged. Invoice delete walk: 4 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-delete-impossible-paid-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-delete-impossible-paid-dark.png` | none |
| 0079 | Money | admin-web | invoices | cross-link | empty | N/A | Invoice cross-links act on one existing invoice detail; there is no empty linkage state. | not applicable | none |
| 0080 | Money | admin-web | invoices | cross-link | loading | GREEN | Held the source invoice detail response and captured the skeleton before tenant/room links became available. Invoice cross-link walk: 5 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-crosslink-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-crosslink-loading-dark.png` | none |
| 0081 | Money | admin-web | invoices | cross-link | error | GREEN | Walked invoice-to-resident linkage with the tenant target forced missing; the target route shows an error instead of a blank or false success. Invoice cross-link walk: 5 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-crosslink-error-target-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-crosslink-error-target-dark.png` | none |
| 0082 | Money | admin-web | invoices | cross-link | success | GREEN | Walked invoice-to-resident and invoice-to-room links to their target detail pages; the earlier draft-to-send server transition also remains proven. Invoice cross-link walk: 5 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-crosslink-tenant-target-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-crosslink-tenant-target-dark.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-send-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-send-success-dark.png` | OPEN-001 |
| 0083 | Money | admin-web | invoices | cross-link | partial | GREEN | Walked the multi-hop chain invoice detail to resident target, back to the same invoice, then to the room target. Invoice cross-link walk: 5 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-crosslink-room-target-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-crosslink-room-target-dark.png` | none |
| 0084 | Money | admin-web | invoices | cross-link | impossible | GREEN | Walked a missing invoice id; the error detail exposes no tenant or room cross-links to operate. Invoice cross-link walk: 5 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-invoice-crosslink-impossible-missing-light.png`; `docs/audit/captures/2026-12-01/money-admin-invoice-crosslink-impossible-missing-dark.png` | none |
| 0085 | Money | admin-web | electricity | list | empty | GREEN | Walked a real server-filtered empty electricity list deep link; the empty state names the active filter and offers Clear the filters. Electricity list edge walk: 6 passed, 0 failed; typecheck 0; lint 0. | `docs/audit/captures/2026-12-01/money-admin-electricity-list-empty-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-list-empty-dark.png` | none |
| 0086 | Money | admin-web | electricity | list | loading | GREEN | Walked the electricity list with the list request held pending; the pending ledger stayed in its loading state in both themes. Electricity list edge walk: 6 passed, 0 failed; typecheck 0; lint 0. | `docs/audit/captures/2026-12-01/money-admin-electricity-list-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-list-loading-dark.png` | none |
| 0087 | Money | admin-web | electricity | list | error | GREEN | Forced a server-list failure; fixed the false empty-table defect so the ledger now shows an explicit retryable error state instead. Electricity list edge walk: 6 passed, 0 failed; typecheck 0; lint 0. | `docs/audit/captures/2026-12-01/money-admin-electricity-list-error-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-list-error-dark.png` | none |
| 0088 | Money | admin-web | electricity | list | success | GREEN | SPINE: after walking a real draft bill creation, opened the populated electricity ledger and verified the bill/month/room content is listed. Electricity spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-electricity-list-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-list-success-dark.png` | none |
| 0089 | Money | admin-web | electricity | list | partial | N/A | N/A: the electricity list has no partial-data state; it is loading, errored, empty or server-loaded. | none | none |
| 0090 | Money | admin-web | electricity | list | impossible | GREEN | Walked malformed status/month deep-link values; the page safely ignores impossible filter values instead of crashing or emptying the ledger. Electricity list edge walk: 6 passed, 0 failed; typecheck 0; lint 0. | `docs/audit/captures/2026-12-01/money-admin-electricity-list-impossible-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-list-impossible-dark.png` | none |
| 0091 | Money | admin-web | electricity | detail | empty | N/A | N/A: an electricity detail route either loads its server bill or shows not found/error; it has no empty-detail state. | none | none |
| 0092 | Money | admin-web | electricity | detail | loading | GREEN | Walked the real electricity detail route with its server request held pending; the skeleton detail state rendered in both themes. Electricity detail edge walk: 4 passed, 0 failed. | `docs/audit/captures/2026-12-01/money-admin-electricity-detail-loading-edge-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-detail-loading-edge-dark.png` | none |
| 0093 | Money | admin-web | electricity | detail | error | GREEN | Forced an electricity detail server failure; the route rendered the explicit server error rather than a blank or false detail. Electricity detail edge walk: 4 passed, 0 failed. | `docs/audit/captures/2026-12-01/money-admin-electricity-detail-error-edge-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-detail-error-edge-dark.png` | none |
| 0094 | Money | admin-web | electricity | detail | success | GREEN | SPINE: opened the server-created draft electricity bill detail and verified the month, draft state and room reading content render. Electricity spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-electricity-detail-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-detail-success-dark.png` | none |
| 0095 | Money | admin-web | electricity | detail | partial | GREEN | Walked the detail route against a partial server payload with invoice cross-link data absent; the bill detail rendered safely instead of crashing. Electricity detail edge walk: 4 passed, 0 failed. | `docs/audit/captures/2026-12-01/money-admin-electricity-detail-partial-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-detail-partial-dark.png` | none |
| 0096 | Money | admin-web | electricity | detail | impossible | GREEN | Walked a well-formed but nonexistent electricity bill id; the route landed on the explicit not-found state. Electricity detail edge walk: 4 passed, 0 failed. | `docs/audit/captures/2026-12-01/money-admin-electricity-detail-impossible-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-detail-impossible-dark.png` | none |
| 0097 | Money | admin-web | electricity | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0098 | Money | admin-web | electricity | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0099 | Money | admin-web | electricity | create | error | RED | Not yet walked on this branch. | pending | none |
| 0100 | Money | admin-web | electricity | create | success | GREEN | SPINE: walked the real New Electricity Bill form end to end: selected a room, entered matching readings and total, saved as draft, and landed on the server-created bill detail. Electricity spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-electricity-create-filled-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-create-filled-dark.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-create-success-detail-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-create-success-detail-dark.png` | none |
| 0101 | Money | admin-web | electricity | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0102 | Money | admin-web | electricity | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0103 | Money | admin-web | electricity | edit | empty | N/A | N/A: an electricity edit form either loads its server bill or shows read error/not found; it has no empty-edit state. | none | none |
| 0104 | Money | admin-web | electricity | edit | loading | GREEN | Walked the electricity edit route with the bill read held pending; the edit skeleton rendered safely in both themes. Electricity edit edge walk: 4 passed, 0 failed; typecheck 0. | `docs/audit/captures/2026-12-01/money-admin-electricity-edit-loading-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-edit-loading-dark.png` | none |
| 0105 | Money | admin-web | electricity | edit | error | GREEN | Forced an electricity edit read failure; the route rendered the explicit server error. Electricity edit edge walk: 4 passed, 0 failed; typecheck 0. | `docs/audit/captures/2026-12-01/money-admin-electricity-edit-error-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-edit-error-dark.png` | none |
| 0106 | Money | admin-web | electricity | edit | success | GREEN | Walked a real draft-bill edit, changed notes only, saved, and re-read the server detail. Electricity edit edge walk: 4 passed, 0 failed; typecheck 0. | `docs/audit/captures/2026-12-01/money-admin-electricity-edit-filled-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-edit-filled-dark.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-edit-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-edit-success-dark.png` | none |
| 0107 | Money | admin-web | electricity | edit | partial | N/A | N/A: an electricity edit either succeeds as one server write or fails; this form has no partial write path. | none | none |
| 0108 | Money | admin-web | electricity | edit | impossible | GREEN | Walked current reading below previous reading; fixed the hidden cross-field validation defect so the impossible input is visibly blocked before any server write. Electricity edit edge walk: 4 passed, 0 failed; typecheck 0. | `docs/audit/captures/2026-12-01/money-admin-electricity-edit-impossible-light.png`; `docs/audit/captures/2026-12-01/money-admin-electricity-edit-impossible-dark.png` | none |
| 0109 | Money | admin-web | electricity | cancel | empty | N/A | N/A: electricity has no cancel flow; its lifecycle is draft -> finalized -> distributed, with edit/delete refusal rules instead. | none | none |
| 0110 | Money | admin-web | electricity | cancel | loading | N/A | N/A: electricity has no cancel flow; its lifecycle is draft -> finalized -> distributed, with edit/delete refusal rules instead. | none | none |
| 0111 | Money | admin-web | electricity | cancel | error | N/A | N/A: electricity has no cancel flow; its lifecycle is draft -> finalized -> distributed, with edit/delete refusal rules instead. | none | none |
| 0112 | Money | admin-web | electricity | cancel | success | N/A | N/A: electricity has no cancel flow; its lifecycle is draft -> finalized -> distributed, with edit/delete refusal rules instead. | none | none |
| 0113 | Money | admin-web | electricity | cancel | partial | N/A | N/A: electricity has no cancel flow; its lifecycle is draft -> finalized -> distributed, with edit/delete refusal rules instead. | none | none |
| 0114 | Money | admin-web | electricity | cancel | impossible | N/A | N/A: electricity has no cancel flow; its lifecycle is draft -> finalized -> distributed, with edit/delete refusal rules instead. | none | none |
| 0115 | Money | admin-web | electricity | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0116 | Money | admin-web | electricity | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0117 | Money | admin-web | electricity | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0118 | Money | admin-web | electricity | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0119 | Money | admin-web | electricity | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0120 | Money | admin-web | electricity | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0121 | Money | admin-web | electricity | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0122 | Money | admin-web | electricity | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0123 | Money | admin-web | electricity | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0124 | Money | admin-web | electricity | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0125 | Money | admin-web | electricity | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0126 | Money | admin-web | electricity | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0127 | Money | admin-web | assets | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0128 | Money | admin-web | assets | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0129 | Money | admin-web | assets | list | error | RED | Not yet walked on this branch. | pending | none |
| 0130 | Money | admin-web | assets | list | success | GREEN | SPINE: opened the populated asset register and verified seeded/audit assets, stock and state content render. Asset spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-assets-list-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-assets-list-success-dark.png` | none |
| 0131 | Money | admin-web | assets | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0132 | Money | admin-web | assets | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0133 | Money | admin-web | assets | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0134 | Money | admin-web | assets | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0135 | Money | admin-web | assets | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0136 | Money | admin-web | assets | detail | success | GREEN | SPINE: opened the server-written audit asset detail and verified identity, location, state and inventory content render. Asset spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-asset-detail-success-light.png`; `docs/audit/captures/2026-12-01/money-admin-asset-detail-success-dark.png` | none |
| 0137 | Money | admin-web | assets | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0138 | Money | admin-web | assets | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0139 | Money | admin-web | assets | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0140 | Money | admin-web | assets | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0141 | Money | admin-web | assets | create | error | RED | Not yet walked on this branch. | pending | none |
| 0142 | Money | admin-web | assets | create | success | GREEN | SPINE: walked Register an asset end to end with a real local write and landed on the server-created asset detail. Asset spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/money-admin-asset-create-filled-light.png`; `docs/audit/captures/2026-12-01/money-admin-asset-create-filled-dark.png`; `docs/audit/captures/2026-12-01/money-admin-asset-create-success-detail-light.png`; `docs/audit/captures/2026-12-01/money-admin-asset-create-success-detail-dark.png` | none |
| 0143 | Money | admin-web | assets | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0144 | Money | admin-web | assets | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0145 | Money | admin-web | assets | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0146 | Money | admin-web | assets | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0147 | Money | admin-web | assets | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0148 | Money | admin-web | assets | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0149 | Money | admin-web | assets | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0150 | Money | admin-web | assets | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0151 | Money | admin-web | assets | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0152 | Money | admin-web | assets | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0153 | Money | admin-web | assets | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0154 | Money | admin-web | assets | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0155 | Money | admin-web | assets | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0156 | Money | admin-web | assets | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0157 | Money | admin-web | assets | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0158 | Money | admin-web | assets | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0159 | Money | admin-web | assets | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0160 | Money | admin-web | assets | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0161 | Money | admin-web | assets | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0162 | Money | admin-web | assets | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0163 | Money | admin-web | assets | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0164 | Money | admin-web | assets | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0165 | Money | admin-web | assets | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0166 | Money | admin-web | assets | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0167 | Money | admin-web | assets | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0168 | Money | admin-web | assets | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0169 | People | admin-web | tenants | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0170 | People | admin-web | tenants | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0171 | People | admin-web | tenants | list | error | RED | Not yet walked on this branch. | pending | none |
| 0172 | People | admin-web | tenants | list | success | GREEN | SPINE: after the real tenant provisioning walk, opened the resident register and verified populated tenant rows render. Tenant spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-tenants-list-success-light.png`; `docs/audit/captures/2026-12-01/people-admin-tenants-list-success-dark.png` | none |
| 0173 | People | admin-web | tenants | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0174 | People | admin-web | tenants | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0175 | People | admin-web | tenants | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0176 | People | admin-web | tenants | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0177 | People | admin-web | tenants | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0178 | People | admin-web | tenants | detail | success | GREEN | SPINE: opened the server-created tenant detail and verified identity plus room/bed/rent/phone content render. Tenant spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-tenant-detail-success-light.png`; `docs/audit/captures/2026-12-01/people-admin-tenant-detail-success-dark.png` | none |
| 0179 | People | admin-web | tenants | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0180 | People | admin-web | tenants | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0181 | People | admin-web | tenants | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0182 | People | admin-web | tenants | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0183 | People | admin-web | tenants | create | error | RED | Not yet walked on this branch. | pending | none |
| 0184 | People | admin-web | tenants | create | success | GREEN | SPINE: walked New Tenant end to end against the replica-set local Mongo boundary: assigned a vacant bed, provisioned the portal account, saw the one-time credential state with the secret redacted in capture, and re-read the tenant from the server. Tenant spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-tenant-create-filled-light.png`; `docs/audit/captures/2026-12-01/people-admin-tenant-create-filled-dark.png`; `docs/audit/captures/2026-12-01/people-admin-tenant-create-credentials-redacted-light.png`; `docs/audit/captures/2026-12-01/people-admin-tenant-create-credentials-redacted-dark.png` | none |
| 0185 | People | admin-web | tenants | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0186 | People | admin-web | tenants | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0187 | People | admin-web | tenants | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0188 | People | admin-web | tenants | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0189 | People | admin-web | tenants | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0190 | People | admin-web | tenants | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0191 | People | admin-web | tenants | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0192 | People | admin-web | tenants | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0193 | People | admin-web | tenants | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0194 | People | admin-web | tenants | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0195 | People | admin-web | tenants | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0196 | People | admin-web | tenants | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0197 | People | admin-web | tenants | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0198 | People | admin-web | tenants | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0199 | People | admin-web | tenants | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0200 | People | admin-web | tenants | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0201 | People | admin-web | tenants | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0202 | People | admin-web | tenants | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0203 | People | admin-web | tenants | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0204 | People | admin-web | tenants | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0205 | People | admin-web | tenants | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0206 | People | admin-web | tenants | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0207 | People | admin-web | tenants | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0208 | People | admin-web | tenants | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0209 | People | admin-web | tenants | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0210 | People | admin-web | tenants | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0211 | People | admin-web | guardians | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0212 | People | admin-web | guardians | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0213 | People | admin-web | guardians | list | error | RED | Not yet walked on this branch. | pending | none |
| 0214 | People | admin-web | guardians | list | success | GREEN | SPINE: after the real guardian provisioning walk, opened the guardian register and verified populated rows render. Guardian spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-guardians-list-success-light.png`; `docs/audit/captures/2026-12-01/people-admin-guardians-list-success-dark.png` | none |
| 0215 | People | admin-web | guardians | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0216 | People | admin-web | guardians | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0217 | People | admin-web | guardians | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0218 | People | admin-web | guardians | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0219 | People | admin-web | guardians | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0220 | People | admin-web | guardians | detail | success | GREEN | SPINE: opened the server-created guardian detail and verified contact, relation and ward content render. Guardian spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-guardian-detail-success-light.png`; `docs/audit/captures/2026-12-01/people-admin-guardian-detail-success-dark.png` | none |
| 0221 | People | admin-web | guardians | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0222 | People | admin-web | guardians | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0223 | People | admin-web | guardians | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0224 | People | admin-web | guardians | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0225 | People | admin-web | guardians | create | error | RED | Not yet walked on this branch. | pending | none |
| 0226 | People | admin-web | guardians | create | success | GREEN | SPINE: walked New Guardian end to end: selected a resident, entered contact truth, provisioned the portal account, saw the one-time credential state with the secret redacted in capture, and re-read the guardian from the server. Guardian spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-guardian-create-filled-light.png`; `docs/audit/captures/2026-12-01/people-admin-guardian-create-filled-dark.png`; `docs/audit/captures/2026-12-01/people-admin-guardian-create-credentials-redacted-light.png`; `docs/audit/captures/2026-12-01/people-admin-guardian-create-credentials-redacted-dark.png` | none |
| 0227 | People | admin-web | guardians | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0228 | People | admin-web | guardians | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0229 | People | admin-web | guardians | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0230 | People | admin-web | guardians | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0231 | People | admin-web | guardians | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0232 | People | admin-web | guardians | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0233 | People | admin-web | guardians | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0234 | People | admin-web | guardians | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0235 | People | admin-web | guardians | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0236 | People | admin-web | guardians | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0237 | People | admin-web | guardians | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0238 | People | admin-web | guardians | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0239 | People | admin-web | guardians | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0240 | People | admin-web | guardians | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0241 | People | admin-web | guardians | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0242 | People | admin-web | guardians | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0243 | People | admin-web | guardians | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0244 | People | admin-web | guardians | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0245 | People | admin-web | guardians | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0246 | People | admin-web | guardians | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0247 | People | admin-web | guardians | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0248 | People | admin-web | guardians | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0249 | People | admin-web | guardians | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0250 | People | admin-web | guardians | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0251 | People | admin-web | guardians | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0252 | People | admin-web | guardians | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0253 | People | admin-web | visitors | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0254 | People | admin-web | visitors | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0255 | People | admin-web | visitors | list | error | RED | Not yet walked on this branch. | pending | none |
| 0256 | People | admin-web | visitors | list | success | GREEN | SPINE: after the real visitor registration walk, opened the visitor register and verified the expected guest row renders. Visitor spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-visitors-list-success-light.png`; `docs/audit/captures/2026-12-01/people-admin-visitors-list-success-dark.png` | none |
| 0257 | People | admin-web | visitors | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0258 | People | admin-web | visitors | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0259 | People | admin-web | visitors | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0260 | People | admin-web | visitors | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0261 | People | admin-web | visitors | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0262 | People | admin-web | visitors | detail | success | GREEN | SPINE: opened the server-created visitor pass detail and verified guest, host, phone, purpose and schedule content render. Visitor spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-visitor-detail-success-light.png`; `docs/audit/captures/2026-12-01/people-admin-visitor-detail-success-dark.png` | none |
| 0263 | People | admin-web | visitors | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0264 | People | admin-web | visitors | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0265 | People | admin-web | visitors | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0266 | People | admin-web | visitors | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0267 | People | admin-web | visitors | create | error | RED | Not yet walked on this branch. | pending | none |
| 0268 | People | admin-web | visitors | create | success | GREEN | SPINE: walked Register Visitor end to end: selected a resident host, entered guest contact/purpose/schedule truth, saved through the real form and landed on the server-created pass detail. Visitor spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-visitor-create-filled-light.png`; `docs/audit/captures/2026-12-01/people-admin-visitor-create-filled-dark.png`; `docs/audit/captures/2026-12-01/people-admin-visitor-create-success-detail-light.png`; `docs/audit/captures/2026-12-01/people-admin-visitor-create-success-detail-dark.png` | none |
| 0269 | People | admin-web | visitors | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0270 | People | admin-web | visitors | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0271 | People | admin-web | visitors | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0272 | People | admin-web | visitors | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0273 | People | admin-web | visitors | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0274 | People | admin-web | visitors | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0275 | People | admin-web | visitors | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0276 | People | admin-web | visitors | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0277 | People | admin-web | visitors | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0278 | People | admin-web | visitors | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0279 | People | admin-web | visitors | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0280 | People | admin-web | visitors | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0281 | People | admin-web | visitors | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0282 | People | admin-web | visitors | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0283 | People | admin-web | visitors | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0284 | People | admin-web | visitors | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0285 | People | admin-web | visitors | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0286 | People | admin-web | visitors | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0287 | People | admin-web | visitors | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0288 | People | admin-web | visitors | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0289 | People | admin-web | visitors | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0290 | People | admin-web | visitors | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0291 | People | admin-web | visitors | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0292 | People | admin-web | visitors | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0293 | People | admin-web | visitors | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0294 | People | admin-web | visitors | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0295 | People | admin-web | attendance | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0296 | People | admin-web | attendance | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0297 | People | admin-web | attendance | list | error | RED | Not yet walked on this branch. | pending | none |
| 0298 | People | admin-web | attendance | list | success | GREEN | SPINE: after the real manual attendance write, opened the attendance register and verified populated rows render. Attendance spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-attendance-list-success-light.png`; `docs/audit/captures/2026-12-01/people-admin-attendance-list-success-dark.png` | none |
| 0299 | People | admin-web | attendance | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0300 | People | admin-web | attendance | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0301 | People | admin-web | attendance | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0302 | People | admin-web | attendance | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0303 | People | admin-web | attendance | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0304 | People | admin-web | attendance | detail | success | GREEN | SPINE: opened the server-created attendance detail and verified resident, presence, time and method content render. Attendance spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-attendance-detail-success-light.png`; `docs/audit/captures/2026-12-01/people-admin-attendance-detail-success-dark.png` | none |
| 0305 | People | admin-web | attendance | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0306 | People | admin-web | attendance | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0307 | People | admin-web | attendance | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0308 | People | admin-web | attendance | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0309 | People | admin-web | attendance | create | error | RED | Not yet walked on this branch. | pending | none |
| 0310 | People | admin-web | attendance | create | success | GREEN | SPINE: walked Mark attendance end to end: used a real resident/day, wrote check-in and check-out truth, saved through the real form and landed on the server-created record detail. Attendance spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-attendance-create-filled-light.png`; `docs/audit/captures/2026-12-01/people-admin-attendance-create-filled-dark.png`; `docs/audit/captures/2026-12-01/people-admin-attendance-create-success-detail-light.png`; `docs/audit/captures/2026-12-01/people-admin-attendance-create-success-detail-dark.png` | none |
| 0311 | People | admin-web | attendance | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0312 | People | admin-web | attendance | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0313 | People | admin-web | attendance | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0314 | People | admin-web | attendance | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0315 | People | admin-web | attendance | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0316 | People | admin-web | attendance | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0317 | People | admin-web | attendance | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0318 | People | admin-web | attendance | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0319 | People | admin-web | attendance | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0320 | People | admin-web | attendance | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0321 | People | admin-web | attendance | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0322 | People | admin-web | attendance | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0323 | People | admin-web | attendance | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0324 | People | admin-web | attendance | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0325 | People | admin-web | attendance | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0326 | People | admin-web | attendance | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0327 | People | admin-web | attendance | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0328 | People | admin-web | attendance | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0329 | People | admin-web | attendance | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0330 | People | admin-web | attendance | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0331 | People | admin-web | attendance | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0332 | People | admin-web | attendance | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0333 | People | admin-web | attendance | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0334 | People | admin-web | attendance | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0335 | People | admin-web | attendance | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0336 | People | admin-web | attendance | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0337 | People | admin-web | leaves | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0338 | People | admin-web | leaves | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0339 | People | admin-web | leaves | list | error | RED | Not yet walked on this branch. | pending | none |
| 0340 | People | admin-web | leaves | list | success | GREEN | SPINE: after the real leave filing walk, opened the leave queue and verified pending rows render. Leave spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed; typecheck exit 0; lint exit 0. | `docs/audit/captures/2026-12-01/people-admin-leaves-list-success-light.png`; `docs/audit/captures/2026-12-01/people-admin-leaves-list-success-dark.png` | none |
| 0341 | People | admin-web | leaves | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0342 | People | admin-web | leaves | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0343 | People | admin-web | leaves | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0344 | People | admin-web | leaves | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0345 | People | admin-web | leaves | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0346 | People | admin-web | leaves | detail | success | GREEN | SPINE: opened the server-created leave detail and verified resident, window, reason and pending state render. Leave spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed; typecheck exit 0; lint exit 0. | `docs/audit/captures/2026-12-01/people-admin-leave-detail-success-light.png`; `docs/audit/captures/2026-12-01/people-admin-leave-detail-success-dark.png` | none |
| 0347 | People | admin-web | leaves | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0348 | People | admin-web | leaves | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0349 | People | admin-web | leaves | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0350 | People | admin-web | leaves | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0351 | People | admin-web | leaves | create | error | RED | Not yet walked on this branch. | pending | none |
| 0352 | People | admin-web | leaves | create | success | GREEN | SPINE: walked Record a leave end to end. The first walk exposed a real boundary defect: POST returned `id`, the form only read `_id`, so it fell back to the list and `/leaves/leaves` showed a blank validation error. Fixed the form to accept either server key, re-walked with a non-overlapping leave, and landed on the server-created detail. Leave spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed; typecheck exit 0; lint exit 0. | `docs/audit/captures/2026-12-01/people-admin-leave-create-filled-light.png`; `docs/audit/captures/2026-12-01/people-admin-leave-create-filled-dark.png`; `docs/audit/captures/2026-12-01/people-admin-leave-create-success-detail-light.png`; `docs/audit/captures/2026-12-01/people-admin-leave-create-success-detail-dark.png` | none |
| 0353 | People | admin-web | leaves | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0354 | People | admin-web | leaves | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0355 | People | admin-web | leaves | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0356 | People | admin-web | leaves | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0357 | People | admin-web | leaves | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0358 | People | admin-web | leaves | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0359 | People | admin-web | leaves | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0360 | People | admin-web | leaves | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0361 | People | admin-web | leaves | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0362 | People | admin-web | leaves | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0363 | People | admin-web | leaves | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0364 | People | admin-web | leaves | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0365 | People | admin-web | leaves | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0366 | People | admin-web | leaves | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0367 | People | admin-web | leaves | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0368 | People | admin-web | leaves | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0369 | People | admin-web | leaves | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0370 | People | admin-web | leaves | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0371 | People | admin-web | leaves | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0372 | People | admin-web | leaves | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0373 | People | admin-web | leaves | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0374 | People | admin-web | leaves | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0375 | People | admin-web | leaves | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0376 | People | admin-web | leaves | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0377 | People | admin-web | leaves | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0378 | People | admin-web | leaves | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0379 | People | admin-web | enquiries | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0380 | People | admin-web | enquiries | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0381 | People | admin-web | enquiries | list | error | RED | Not yet walked on this branch. | pending | none |
| 0382 | People | admin-web | enquiries | list | success | GREEN | SPINE: after the real enquiry write, opened the enquiry queue and verified the lead row renders. Enquiry spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-enquiries-list-success-light.png`; `docs/audit/captures/2026-12-01/people-admin-enquiries-list-success-dark.png` | none |
| 0383 | People | admin-web | enquiries | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0384 | People | admin-web | enquiries | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0385 | People | admin-web | enquiries | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0386 | People | admin-web | enquiries | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0387 | People | admin-web | enquiries | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0388 | People | admin-web | enquiries | detail | success | GREEN | SPINE: opened the server-created enquiry detail and verified contact, sharing, source and message content render. Enquiry spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-enquiry-detail-success-light.png`; `docs/audit/captures/2026-12-01/people-admin-enquiry-detail-success-dark.png` | none |
| 0389 | People | admin-web | enquiries | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0390 | People | admin-web | enquiries | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0391 | People | admin-web | enquiries | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0392 | People | admin-web | enquiries | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0393 | People | admin-web | enquiries | create | error | RED | Not yet walked on this branch. | pending | none |
| 0394 | People | admin-web | enquiries | create | success | GREEN | SPINE: walked New Enquiry end to end: entered prospect contact, requirement and message truth, saved through the real form, landed in the queue and re-read the lead from the server. Enquiry spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/people-admin-enquiry-create-filled-light.png`; `docs/audit/captures/2026-12-01/people-admin-enquiry-create-filled-dark.png`; `docs/audit/captures/2026-12-01/people-admin-enquiry-create-success-list-light.png`; `docs/audit/captures/2026-12-01/people-admin-enquiry-create-success-list-dark.png` | none |
| 0395 | People | admin-web | enquiries | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0396 | People | admin-web | enquiries | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0397 | People | admin-web | enquiries | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0398 | People | admin-web | enquiries | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0399 | People | admin-web | enquiries | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0400 | People | admin-web | enquiries | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0401 | People | admin-web | enquiries | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0402 | People | admin-web | enquiries | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0403 | People | admin-web | enquiries | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0404 | People | admin-web | enquiries | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0405 | People | admin-web | enquiries | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0406 | People | admin-web | enquiries | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0407 | People | admin-web | enquiries | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0408 | People | admin-web | enquiries | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0409 | People | admin-web | enquiries | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0410 | People | admin-web | enquiries | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0411 | People | admin-web | enquiries | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0412 | People | admin-web | enquiries | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0413 | People | admin-web | enquiries | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0414 | People | admin-web | enquiries | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0415 | People | admin-web | enquiries | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0416 | People | admin-web | enquiries | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0417 | People | admin-web | enquiries | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0418 | People | admin-web | enquiries | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0419 | People | admin-web | enquiries | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0420 | People | admin-web | enquiries | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0421 | Home | admin-web | rooms | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0422 | Home | admin-web | rooms | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0423 | Home | admin-web | rooms | list | error | RED | Not yet walked on this branch. | pending | none |
| 0424 | Home | admin-web | rooms | list | success | GREEN | SPINE: after the real room creation walk, opened the room register and verified populated room rows render. Room spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/home-admin-rooms-list-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-rooms-list-success-dark.png` | none |
| 0425 | Home | admin-web | rooms | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0426 | Home | admin-web | rooms | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0427 | Home | admin-web | rooms | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0428 | Home | admin-web | rooms | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0429 | Home | admin-web | rooms | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0430 | Home | admin-web | rooms | detail | success | GREEN | SPINE: opened the server-created room detail and verified floor, bed, rent and sharing content render. Room spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/home-admin-room-detail-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-room-detail-success-dark.png` | none |
| 0431 | Home | admin-web | rooms | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0432 | Home | admin-web | rooms | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0433 | Home | admin-web | rooms | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0434 | Home | admin-web | rooms | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0435 | Home | admin-web | rooms | create | error | RED | Not yet walked on this branch. | pending | none |
| 0436 | Home | admin-web | rooms | create | success | GREEN | SPINE: walked New Room end to end with a unique room number, floor, sharing type and rent, saved through the real form, landed in the register and re-read the room from the server. Room spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/home-admin-room-create-filled-light.png`; `docs/audit/captures/2026-12-01/home-admin-room-create-filled-dark.png`; `docs/audit/captures/2026-12-01/home-admin-room-create-success-list-light.png`; `docs/audit/captures/2026-12-01/home-admin-room-create-success-list-dark.png` | none |
| 0437 | Home | admin-web | rooms | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0438 | Home | admin-web | rooms | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0439 | Home | admin-web | rooms | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0440 | Home | admin-web | rooms | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0441 | Home | admin-web | rooms | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0442 | Home | admin-web | rooms | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0443 | Home | admin-web | rooms | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0444 | Home | admin-web | rooms | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0445 | Home | admin-web | rooms | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0446 | Home | admin-web | rooms | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0447 | Home | admin-web | rooms | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0448 | Home | admin-web | rooms | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0449 | Home | admin-web | rooms | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0450 | Home | admin-web | rooms | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0451 | Home | admin-web | rooms | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0452 | Home | admin-web | rooms | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0453 | Home | admin-web | rooms | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0454 | Home | admin-web | rooms | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0455 | Home | admin-web | rooms | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0456 | Home | admin-web | rooms | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0457 | Home | admin-web | rooms | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0458 | Home | admin-web | rooms | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0459 | Home | admin-web | rooms | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0460 | Home | admin-web | rooms | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0461 | Home | admin-web | rooms | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0462 | Home | admin-web | rooms | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0463 | Home | admin-web | floors | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0464 | Home | admin-web | floors | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0465 | Home | admin-web | floors | list | error | RED | Not yet walked on this branch. | pending | none |
| 0466 | Home | admin-web | floors | list | success | GREEN | SPINE: after the real floor creation walk, opened the floor register and verified populated floor rows render. Floor spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/home-admin-floors-list-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-floors-list-success-dark.png` | none |
| 0467 | Home | admin-web | floors | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0468 | Home | admin-web | floors | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0469 | Home | admin-web | floors | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0470 | Home | admin-web | floors | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0471 | Home | admin-web | floors | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0472 | Home | admin-web | floors | detail | success | GREEN | SPINE: opened the server-created floor detail and verified level, room and amenity content render. Floor spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/home-admin-floor-detail-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-floor-detail-success-dark.png` | none |
| 0473 | Home | admin-web | floors | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0474 | Home | admin-web | floors | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0475 | Home | admin-web | floors | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0476 | Home | admin-web | floors | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0477 | Home | admin-web | floors | create | error | RED | Not yet walked on this branch. | pending | none |
| 0478 | Home | admin-web | floors | create | success | GREEN | SPINE: walked New Floor end to end with a unique label/level and initial capacity, saved through the real form and landed on the server-created floor detail. Floor spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/home-admin-floor-create-filled-light.png`; `docs/audit/captures/2026-12-01/home-admin-floor-create-filled-dark.png`; `docs/audit/captures/2026-12-01/home-admin-floor-create-success-detail-light.png`; `docs/audit/captures/2026-12-01/home-admin-floor-create-success-detail-dark.png` | none |
| 0479 | Home | admin-web | floors | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0480 | Home | admin-web | floors | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0481 | Home | admin-web | floors | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0482 | Home | admin-web | floors | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0483 | Home | admin-web | floors | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0484 | Home | admin-web | floors | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0485 | Home | admin-web | floors | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0486 | Home | admin-web | floors | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0487 | Home | admin-web | floors | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0488 | Home | admin-web | floors | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0489 | Home | admin-web | floors | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0490 | Home | admin-web | floors | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0491 | Home | admin-web | floors | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0492 | Home | admin-web | floors | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0493 | Home | admin-web | floors | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0494 | Home | admin-web | floors | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0495 | Home | admin-web | floors | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0496 | Home | admin-web | floors | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0497 | Home | admin-web | floors | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0498 | Home | admin-web | floors | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0499 | Home | admin-web | floors | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0500 | Home | admin-web | floors | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0501 | Home | admin-web | floors | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0502 | Home | admin-web | floors | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0503 | Home | admin-web | floors | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0504 | Home | admin-web | floors | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0505 | Home | admin-web | services | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0506 | Home | admin-web | services | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0507 | Home | admin-web | services | list | error | RED | Not yet walked on this branch. | pending | none |
| 0508 | Home | admin-web | services | list | success | GREEN | SPINE: after the real service provisioning walk, opened the service board and verified populated floor-service rows render. Service spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/home-admin-services-list-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-services-list-success-dark.png` | none |
| 0509 | Home | admin-web | services | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0510 | Home | admin-web | services | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0511 | Home | admin-web | services | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0512 | Home | admin-web | services | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0513 | Home | admin-web | services | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0514 | Home | admin-web | services | detail | success | GREEN | SPINE: opened the server-created service detail and verified floor, type and operational state render. Service spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/home-admin-service-detail-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-service-detail-success-dark.png` | none |
| 0515 | Home | admin-web | services | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0516 | Home | admin-web | services | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0517 | Home | admin-web | services | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0518 | Home | admin-web | services | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0519 | Home | admin-web | services | create | error | RED | Not yet walked on this branch. | pending | none |
| 0520 | Home | admin-web | services | create | success | GREEN | SPINE: walked Provision a service end to end against the audit floor, saved through the real form, landed on the server-filtered board and re-read the provisioned row from the server. Service spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/home-admin-service-create-filled-light.png`; `docs/audit/captures/2026-12-01/home-admin-service-create-filled-dark.png`; `docs/audit/captures/2026-12-01/home-admin-service-create-success-list-light.png`; `docs/audit/captures/2026-12-01/home-admin-service-create-success-list-dark.png` | none |
| 0521 | Home | admin-web | services | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0522 | Home | admin-web | services | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0523 | Home | admin-web | services | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0524 | Home | admin-web | services | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0525 | Home | admin-web | services | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0526 | Home | admin-web | services | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0527 | Home | admin-web | services | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0528 | Home | admin-web | services | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0529 | Home | admin-web | services | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0530 | Home | admin-web | services | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0531 | Home | admin-web | services | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0532 | Home | admin-web | services | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0533 | Home | admin-web | services | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0534 | Home | admin-web | services | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0535 | Home | admin-web | services | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0536 | Home | admin-web | services | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0537 | Home | admin-web | services | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0538 | Home | admin-web | services | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0539 | Home | admin-web | services | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0540 | Home | admin-web | services | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0541 | Home | admin-web | services | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0542 | Home | admin-web | services | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0543 | Home | admin-web | services | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0544 | Home | admin-web | services | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0545 | Home | admin-web | services | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0546 | Home | admin-web | services | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0547 | Home | admin-web | menus | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0548 | Home | admin-web | menus | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0549 | Home | admin-web | menus | list | error | RED | Not yet walked on this branch. | pending | none |
| 0550 | Home | admin-web | menus | list | success | GREEN | SPINE: after the real menu planning walk, opened the menu board and verified planned day rows render. Menu spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/home-admin-menus-list-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-menus-list-success-dark.png` | none |
| 0551 | Home | admin-web | menus | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0552 | Home | admin-web | menus | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0553 | Home | admin-web | menus | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0554 | Home | admin-web | menus | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0555 | Home | admin-web | menus | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0556 | Home | admin-web | menus | detail | success | GREEN | SPINE: opened the server-created menu day and verified date plus dish content render. Menu spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/home-admin-menu-detail-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-menu-detail-success-dark.png` | none |
| 0557 | Home | admin-web | menus | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0558 | Home | admin-web | menus | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0559 | Home | admin-web | menus | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0560 | Home | admin-web | menus | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0561 | Home | admin-web | menus | create | error | RED | Not yet walked on this branch. | pending | none |
| 0562 | Home | admin-web | menus | create | success | GREEN | SPINE: walked Plan a day end to end for a future date, entered a real breakfast dish, saved through the real form and landed on the server-created day. Menu spine walk: 3 passed, 0 failed; Playwright chromium: 16 passed. | `docs/audit/captures/2026-12-01/home-admin-menu-create-filled-light.png`; `docs/audit/captures/2026-12-01/home-admin-menu-create-filled-dark.png`; `docs/audit/captures/2026-12-01/home-admin-menu-create-success-detail-light.png`; `docs/audit/captures/2026-12-01/home-admin-menu-create-success-detail-dark.png` | none |
| 0563 | Home | admin-web | menus | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0564 | Home | admin-web | menus | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0565 | Home | admin-web | menus | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0566 | Home | admin-web | menus | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0567 | Home | admin-web | menus | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0568 | Home | admin-web | menus | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0569 | Home | admin-web | menus | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0570 | Home | admin-web | menus | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0571 | Home | admin-web | menus | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0572 | Home | admin-web | menus | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0573 | Home | admin-web | menus | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0574 | Home | admin-web | menus | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0575 | Home | admin-web | menus | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0576 | Home | admin-web | menus | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0577 | Home | admin-web | menus | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0578 | Home | admin-web | menus | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0579 | Home | admin-web | menus | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0580 | Home | admin-web | menus | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0581 | Home | admin-web | menus | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0582 | Home | admin-web | menus | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0583 | Home | admin-web | menus | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0584 | Home | admin-web | menus | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0585 | Home | admin-web | menus | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0586 | Home | admin-web | menus | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0587 | Home | admin-web | menus | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0588 | Home | admin-web | menus | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0589 | Home | admin-web | meals | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0590 | Home | admin-web | meals | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0591 | Home | admin-web | meals | list | error | RED | Not yet walked on this branch. | pending | none |
| 0592 | Home | admin-web | meals | list | success | GREEN | SPINE: after the real meal feedback walk, opened the feedback list and verified the server-created rating renders. Meal spine walk: 3 passed, 0 failed; controlled Select regression: 1 passed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/home-admin-meals-list-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-meals-list-success-dark.png` | none |
| 0593 | Home | admin-web | meals | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0594 | Home | admin-web | meals | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0595 | Home | admin-web | meals | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0596 | Home | admin-web | meals | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0597 | Home | admin-web | meals | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0598 | Home | admin-web | meals | detail | success | GREEN | SPINE: opened the server-created meal feedback detail and verified resident, day, meal, rating and comment render. Meal spine walk: 3 passed, 0 failed; controlled Select regression: 1 passed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/home-admin-meal-detail-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-meal-detail-success-dark.png` | none |
| 0599 | Home | admin-web | meals | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0600 | Home | admin-web | meals | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0601 | Home | admin-web | meals | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0602 | Home | admin-web | meals | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0603 | Home | admin-web | meals | create | error | RED | Not yet walked on this branch. | pending | none |
| 0604 | Home | admin-web | meals | create | success | GREEN | SPINE: filled resident, day, meal, rating and comment, saved the rating, and landed on the feedback list containing the server-created row. Meal spine walk: 3 passed, 0 failed; controlled Select regression: 1 passed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/home-admin-meal-create-filled-light.png`; `docs/audit/captures/2026-12-01/home-admin-meal-create-filled-dark.png`; `docs/audit/captures/2026-12-01/home-admin-meal-create-success-list-light.png`; `docs/audit/captures/2026-12-01/home-admin-meal-create-success-list-dark.png` | none |
| 0605 | Home | admin-web | meals | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0606 | Home | admin-web | meals | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0607 | Home | admin-web | meals | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0608 | Home | admin-web | meals | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0609 | Home | admin-web | meals | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0610 | Home | admin-web | meals | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0611 | Home | admin-web | meals | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0612 | Home | admin-web | meals | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0613 | Home | admin-web | meals | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0614 | Home | admin-web | meals | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0615 | Home | admin-web | meals | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0616 | Home | admin-web | meals | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0617 | Home | admin-web | meals | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0618 | Home | admin-web | meals | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0619 | Home | admin-web | meals | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0620 | Home | admin-web | meals | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0621 | Home | admin-web | meals | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0622 | Home | admin-web | meals | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0623 | Home | admin-web | meals | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0624 | Home | admin-web | meals | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0625 | Home | admin-web | meals | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0626 | Home | admin-web | meals | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0627 | Home | admin-web | meals | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0628 | Home | admin-web | meals | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0629 | Home | admin-web | meals | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0630 | Home | admin-web | meals | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0631 | Home | admin-web | laundry | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0632 | Home | admin-web | laundry | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0633 | Home | admin-web | laundry | list | error | RED | Not yet walked on this branch. | pending | none |
| 0634 | Home | admin-web | laundry | list | success | GREEN | SPINE: after the real laundry booking walk, opened the slot queue and verified the created booking row renders with resident, time, items and status. Laundry spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/home-admin-laundry-list-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-laundry-list-success-dark.png` | none |
| 0635 | Home | admin-web | laundry | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0636 | Home | admin-web | laundry | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0637 | Home | admin-web | laundry | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0638 | Home | admin-web | laundry | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0639 | Home | admin-web | laundry | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0640 | Home | admin-web | laundry | detail | success | GREEN | SPINE: opened the server-created laundry slot and verified resident, slot time, items, status and note render. Laundry spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/home-admin-laundry-detail-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-laundry-detail-success-dark.png` | none |
| 0641 | Home | admin-web | laundry | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0642 | Home | admin-web | laundry | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0643 | Home | admin-web | laundry | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0644 | Home | admin-web | laundry | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0645 | Home | admin-web | laundry | create | error | RED | Not yet walked on this branch. | pending | none |
| 0646 | Home | admin-web | laundry | create | success | GREEN | SPINE: filled resident, slot date, slot time, items and note, booked the slot, and landed on the server-created detail. Laundry spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/home-admin-laundry-create-filled-light.png`; `docs/audit/captures/2026-12-01/home-admin-laundry-create-filled-dark.png`; `docs/audit/captures/2026-12-01/home-admin-laundry-create-success-detail-light.png`; `docs/audit/captures/2026-12-01/home-admin-laundry-create-success-detail-dark.png` | none |
| 0647 | Home | admin-web | laundry | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0648 | Home | admin-web | laundry | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0649 | Home | admin-web | laundry | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0650 | Home | admin-web | laundry | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0651 | Home | admin-web | laundry | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0652 | Home | admin-web | laundry | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0653 | Home | admin-web | laundry | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0654 | Home | admin-web | laundry | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0655 | Home | admin-web | laundry | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0656 | Home | admin-web | laundry | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0657 | Home | admin-web | laundry | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0658 | Home | admin-web | laundry | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0659 | Home | admin-web | laundry | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0660 | Home | admin-web | laundry | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0661 | Home | admin-web | laundry | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0662 | Home | admin-web | laundry | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0663 | Home | admin-web | laundry | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0664 | Home | admin-web | laundry | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0665 | Home | admin-web | laundry | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0666 | Home | admin-web | laundry | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0667 | Home | admin-web | laundry | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0668 | Home | admin-web | laundry | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0669 | Home | admin-web | laundry | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0670 | Home | admin-web | laundry | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0671 | Home | admin-web | laundry | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0672 | Home | admin-web | laundry | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0673 | Home | admin-web | washing-machines | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0674 | Home | admin-web | washing-machines | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0675 | Home | admin-web | washing-machines | list | error | RED | Not yet walked on this branch. | pending | none |
| 0676 | Home | admin-web | washing-machines | list | success | GREEN | SPINE: after the real machine registration walk, opened the machine list and verified the created machine renders in its floor group. Washing-machine spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/home-admin-washing-machines-list-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-washing-machines-list-success-dark.png` | none |
| 0677 | Home | admin-web | washing-machines | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0678 | Home | admin-web | washing-machines | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0679 | Home | admin-web | washing-machines | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0680 | Home | admin-web | washing-machines | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0681 | Home | admin-web | washing-machines | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0682 | Home | admin-web | washing-machines | detail | success | GREEN | SPINE: opened the server-created washing machine and verified number, label, floor, timer, status and notes render. Washing-machine spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/home-admin-washing-machine-detail-success-light.png`; `docs/audit/captures/2026-12-01/home-admin-washing-machine-detail-success-dark.png` | none |
| 0683 | Home | admin-web | washing-machines | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0684 | Home | admin-web | washing-machines | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0685 | Home | admin-web | washing-machines | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0686 | Home | admin-web | washing-machines | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0687 | Home | admin-web | washing-machines | create | error | RED | Not yet walked on this branch. | pending | none |
| 0688 | Home | admin-web | washing-machines | create | success | GREEN | SPINE: filled floor, machine number, label, timer and notes, saved the machine, and landed on the list containing the server-created machine. Washing-machine spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/home-admin-washing-machine-create-filled-light.png`; `docs/audit/captures/2026-12-01/home-admin-washing-machine-create-filled-dark.png`; `docs/audit/captures/2026-12-01/home-admin-washing-machine-create-success-list-light.png`; `docs/audit/captures/2026-12-01/home-admin-washing-machine-create-success-list-dark.png` | none |
| 0689 | Home | admin-web | washing-machines | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0690 | Home | admin-web | washing-machines | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0691 | Home | admin-web | washing-machines | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0692 | Home | admin-web | washing-machines | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0693 | Home | admin-web | washing-machines | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0694 | Home | admin-web | washing-machines | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0695 | Home | admin-web | washing-machines | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0696 | Home | admin-web | washing-machines | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0697 | Home | admin-web | washing-machines | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0698 | Home | admin-web | washing-machines | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0699 | Home | admin-web | washing-machines | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0700 | Home | admin-web | washing-machines | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0701 | Home | admin-web | washing-machines | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0702 | Home | admin-web | washing-machines | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0703 | Home | admin-web | washing-machines | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0704 | Home | admin-web | washing-machines | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0705 | Home | admin-web | washing-machines | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0706 | Home | admin-web | washing-machines | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0707 | Home | admin-web | washing-machines | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0708 | Home | admin-web | washing-machines | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0709 | Home | admin-web | washing-machines | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0710 | Home | admin-web | washing-machines | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0711 | Home | admin-web | washing-machines | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0712 | Home | admin-web | washing-machines | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0713 | Home | admin-web | washing-machines | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0714 | Home | admin-web | washing-machines | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0715 | Comms and ops | admin-web | complaints | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0716 | Comms and ops | admin-web | complaints | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0717 | Comms and ops | admin-web | complaints | list | error | RED | Not yet walked on this branch. | pending | none |
| 0718 | Comms and ops | admin-web | complaints | list | success | GREEN | SPINE: after the real complaint filing walk, opened the complaint register and verified the created complaint row renders. Complaint spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-complaints-list-success-light.png`; `docs/audit/captures/2026-12-01/comms-admin-complaints-list-success-dark.png` | none |
| 0719 | Comms and ops | admin-web | complaints | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0720 | Comms and ops | admin-web | complaints | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0721 | Comms and ops | admin-web | complaints | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0722 | Comms and ops | admin-web | complaints | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0723 | Comms and ops | admin-web | complaints | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0724 | Comms and ops | admin-web | complaints | detail | success | GREEN | SPINE: opened the server-created complaint and verified title, description, category, priority and status render. Complaint spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-complaint-detail-success-light.png`; `docs/audit/captures/2026-12-01/comms-admin-complaint-detail-success-dark.png` | none |
| 0725 | Comms and ops | admin-web | complaints | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0726 | Comms and ops | admin-web | complaints | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0727 | Comms and ops | admin-web | complaints | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0728 | Comms and ops | admin-web | complaints | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0729 | Comms and ops | admin-web | complaints | create | error | RED | Not yet walked on this branch. | pending | none |
| 0730 | Comms and ops | admin-web | complaints | create | success | GREEN | SPINE: filled tenant, category, title and description, submitted the complaint, fixed the Mongoose id boundary that dropped the created detail route, and landed on the server-created complaint. Complaint spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-complaint-create-filled-light.png`; `docs/audit/captures/2026-12-01/comms-admin-complaint-create-filled-dark.png`; `docs/audit/captures/2026-12-01/comms-admin-complaint-create-success-detail-light.png`; `docs/audit/captures/2026-12-01/comms-admin-complaint-create-success-detail-dark.png` | none |
| 0731 | Comms and ops | admin-web | complaints | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0732 | Comms and ops | admin-web | complaints | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0733 | Comms and ops | admin-web | complaints | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0734 | Comms and ops | admin-web | complaints | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0735 | Comms and ops | admin-web | complaints | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0736 | Comms and ops | admin-web | complaints | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0737 | Comms and ops | admin-web | complaints | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0738 | Comms and ops | admin-web | complaints | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0739 | Comms and ops | admin-web | complaints | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0740 | Comms and ops | admin-web | complaints | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0741 | Comms and ops | admin-web | complaints | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0742 | Comms and ops | admin-web | complaints | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0743 | Comms and ops | admin-web | complaints | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0744 | Comms and ops | admin-web | complaints | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0745 | Comms and ops | admin-web | complaints | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0746 | Comms and ops | admin-web | complaints | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0747 | Comms and ops | admin-web | complaints | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0748 | Comms and ops | admin-web | complaints | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0749 | Comms and ops | admin-web | complaints | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0750 | Comms and ops | admin-web | complaints | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0751 | Comms and ops | admin-web | complaints | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0752 | Comms and ops | admin-web | complaints | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0753 | Comms and ops | admin-web | complaints | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0754 | Comms and ops | admin-web | complaints | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0755 | Comms and ops | admin-web | complaints | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0756 | Comms and ops | admin-web | complaints | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0757 | Comms and ops | admin-web | notices | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0758 | Comms and ops | admin-web | notices | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0759 | Comms and ops | admin-web | notices | list | error | RED | Not yet walked on this branch. | pending | none |
| 0760 | Comms and ops | admin-web | notices | list | success | GREEN | SPINE: after the real notice posting walk, opened the notice board and verified the created notice row renders. Notice spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-notices-list-success-light.png`; `docs/audit/captures/2026-12-01/comms-admin-notices-list-success-dark.png` | none |
| 0761 | Comms and ops | admin-web | notices | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0762 | Comms and ops | admin-web | notices | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0763 | Comms and ops | admin-web | notices | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0764 | Comms and ops | admin-web | notices | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0765 | Comms and ops | admin-web | notices | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0766 | Comms and ops | admin-web | notices | detail | success | GREEN | SPINE: opened the server-created notice and verified title, content, audience and pinned state render. Notice spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-notice-detail-success-light.png`; `docs/audit/captures/2026-12-01/comms-admin-notice-detail-success-dark.png` | none |
| 0767 | Comms and ops | admin-web | notices | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0768 | Comms and ops | admin-web | notices | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0769 | Comms and ops | admin-web | notices | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0770 | Comms and ops | admin-web | notices | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0771 | Comms and ops | admin-web | notices | create | error | RED | Not yet walked on this branch. | pending | none |
| 0772 | Comms and ops | admin-web | notices | create | success | GREEN | SPINE: filled title and content for all tenants, posted the notice, and landed on the list containing the server-created notice. Notice spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-notice-create-filled-light.png`; `docs/audit/captures/2026-12-01/comms-admin-notice-create-filled-dark.png`; `docs/audit/captures/2026-12-01/comms-admin-notice-create-success-list-light.png`; `docs/audit/captures/2026-12-01/comms-admin-notice-create-success-list-dark.png` | none |
| 0773 | Comms and ops | admin-web | notices | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0774 | Comms and ops | admin-web | notices | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0775 | Comms and ops | admin-web | notices | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0776 | Comms and ops | admin-web | notices | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0777 | Comms and ops | admin-web | notices | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0778 | Comms and ops | admin-web | notices | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0779 | Comms and ops | admin-web | notices | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0780 | Comms and ops | admin-web | notices | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0781 | Comms and ops | admin-web | notices | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0782 | Comms and ops | admin-web | notices | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0783 | Comms and ops | admin-web | notices | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0784 | Comms and ops | admin-web | notices | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0785 | Comms and ops | admin-web | notices | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0786 | Comms and ops | admin-web | notices | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0787 | Comms and ops | admin-web | notices | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0788 | Comms and ops | admin-web | notices | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0789 | Comms and ops | admin-web | notices | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0790 | Comms and ops | admin-web | notices | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0791 | Comms and ops | admin-web | notices | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0792 | Comms and ops | admin-web | notices | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0793 | Comms and ops | admin-web | notices | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0794 | Comms and ops | admin-web | notices | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0795 | Comms and ops | admin-web | notices | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0796 | Comms and ops | admin-web | notices | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0797 | Comms and ops | admin-web | notices | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0798 | Comms and ops | admin-web | notices | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0799 | Comms and ops | admin-web | notifications | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0800 | Comms and ops | admin-web | notifications | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0801 | Comms and ops | admin-web | notifications | list | error | RED | Not yet walked on this branch. | pending | none |
| 0802 | Comms and ops | admin-web | notifications | list | success | GREEN | SPINE: after the real broadcast walk with external push disabled, opened notification history and verified the created broadcast row renders. Notification spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-notifications-list-success-light.png`; `docs/audit/captures/2026-12-01/comms-admin-notifications-list-success-dark.png` | none |
| 0803 | Comms and ops | admin-web | notifications | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0804 | Comms and ops | admin-web | notifications | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0805 | Comms and ops | admin-web | notifications | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0806 | Comms and ops | admin-web | notifications | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0807 | Comms and ops | admin-web | notifications | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0808 | Comms and ops | admin-web | notifications | detail | success | GREEN | SPINE: opened the server-created broadcast and verified title, message, audience, type and recipient truth render. Notification spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-notification-detail-success-light.png`; `docs/audit/captures/2026-12-01/comms-admin-notification-detail-success-dark.png` | none |
| 0809 | Comms and ops | admin-web | notifications | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0810 | Comms and ops | admin-web | notifications | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0811 | Comms and ops | admin-web | notifications | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0812 | Comms and ops | admin-web | notifications | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0813 | Comms and ops | admin-web | notifications | create | error | RED | Not yet walked on this branch. | pending | none |
| 0814 | Comms and ops | admin-web | notifications | create | success | GREEN | SPINE: filled title and message for all tenants, disabled external push for the local proof, sent the broadcast, and verified the server-reported delivery result. Notification spine walk: 3 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-notification-create-filled-light.png`; `docs/audit/captures/2026-12-01/comms-admin-notification-create-filled-dark.png`; `docs/audit/captures/2026-12-01/comms-admin-notification-create-success-compose-light.png`; `docs/audit/captures/2026-12-01/comms-admin-notification-create-success-compose-dark.png` | none |
| 0815 | Comms and ops | admin-web | notifications | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0816 | Comms and ops | admin-web | notifications | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0817 | Comms and ops | admin-web | notifications | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0818 | Comms and ops | admin-web | notifications | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0819 | Comms and ops | admin-web | notifications | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0820 | Comms and ops | admin-web | notifications | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0821 | Comms and ops | admin-web | notifications | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0822 | Comms and ops | admin-web | notifications | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0823 | Comms and ops | admin-web | notifications | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0824 | Comms and ops | admin-web | notifications | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0825 | Comms and ops | admin-web | notifications | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0826 | Comms and ops | admin-web | notifications | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0827 | Comms and ops | admin-web | notifications | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0828 | Comms and ops | admin-web | notifications | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0829 | Comms and ops | admin-web | notifications | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0830 | Comms and ops | admin-web | notifications | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0831 | Comms and ops | admin-web | notifications | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0832 | Comms and ops | admin-web | notifications | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0833 | Comms and ops | admin-web | notifications | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0834 | Comms and ops | admin-web | notifications | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0835 | Comms and ops | admin-web | notifications | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0836 | Comms and ops | admin-web | notifications | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0837 | Comms and ops | admin-web | notifications | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0838 | Comms and ops | admin-web | notifications | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0839 | Comms and ops | admin-web | notifications | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0840 | Comms and ops | admin-web | notifications | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0841 | Comms and ops | admin-web | audit-logs | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0842 | Comms and ops | admin-web | audit-logs | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0843 | Comms and ops | admin-web | audit-logs | list | error | RED | Not yet walked on this branch. | pending | none |
| 0844 | Comms and ops | admin-web | audit-logs | list | success | GREEN | SPINE: opened the audit register and verified action/resource rows from the real CRUD walks render. Ops spine walk: 6 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-audit-logs-list-success-light.png`; `docs/audit/captures/2026-12-01/comms-admin-audit-logs-list-success-dark.png` | none |
| 0845 | Comms and ops | admin-web | audit-logs | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0846 | Comms and ops | admin-web | audit-logs | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0847 | Comms and ops | admin-web | audit-logs | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0848 | Comms and ops | admin-web | audit-logs | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0849 | Comms and ops | admin-web | audit-logs | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0850 | Comms and ops | admin-web | audit-logs | detail | success | GREEN | SPINE: opened an audit row inspector and verified action, resource, actor, timestamp and metadata truth render. Ops spine walk: 6 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-audit-log-detail-success-light.png`; `docs/audit/captures/2026-12-01/comms-admin-audit-log-detail-success-dark.png` | none |
| 0851 | Comms and ops | admin-web | audit-logs | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0852 | Comms and ops | admin-web | audit-logs | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0853 | Comms and ops | admin-web | audit-logs | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0854 | Comms and ops | admin-web | audit-logs | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0855 | Comms and ops | admin-web | audit-logs | create | error | RED | Not yet walked on this branch. | pending | none |
| 0856 | Comms and ops | admin-web | audit-logs | create | success | N/A | N/A: audit entries are server-written by other actions; there is no user-facing audit-log create flow. | none | none |
| 0857 | Comms and ops | admin-web | audit-logs | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0858 | Comms and ops | admin-web | audit-logs | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0859 | Comms and ops | admin-web | audit-logs | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0860 | Comms and ops | admin-web | audit-logs | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0861 | Comms and ops | admin-web | audit-logs | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0862 | Comms and ops | admin-web | audit-logs | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0863 | Comms and ops | admin-web | audit-logs | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0864 | Comms and ops | admin-web | audit-logs | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0865 | Comms and ops | admin-web | audit-logs | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0866 | Comms and ops | admin-web | audit-logs | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0867 | Comms and ops | admin-web | audit-logs | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0868 | Comms and ops | admin-web | audit-logs | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0869 | Comms and ops | admin-web | audit-logs | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0870 | Comms and ops | admin-web | audit-logs | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0871 | Comms and ops | admin-web | audit-logs | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0872 | Comms and ops | admin-web | audit-logs | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0873 | Comms and ops | admin-web | audit-logs | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0874 | Comms and ops | admin-web | audit-logs | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0875 | Comms and ops | admin-web | audit-logs | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0876 | Comms and ops | admin-web | audit-logs | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0877 | Comms and ops | admin-web | audit-logs | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0878 | Comms and ops | admin-web | audit-logs | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0879 | Comms and ops | admin-web | audit-logs | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0880 | Comms and ops | admin-web | audit-logs | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0881 | Comms and ops | admin-web | audit-logs | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0882 | Comms and ops | admin-web | audit-logs | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0883 | Comms and ops | admin-web | export | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0884 | Comms and ops | admin-web | export | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0885 | Comms and ops | admin-web | export | list | error | RED | Not yet walked on this branch. | pending | none |
| 0886 | Comms and ops | admin-web | export | list | success | GREEN | SPINE: opened Data Export and verified the export catalog and tenant export control render. Ops spine walk: 6 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-export-list-success-light.png`; `docs/audit/captures/2026-12-01/comms-admin-export-list-success-dark.png` | none |
| 0887 | Comms and ops | admin-web | export | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0888 | Comms and ops | admin-web | export | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0889 | Comms and ops | admin-web | export | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0890 | Comms and ops | admin-web | export | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0891 | Comms and ops | admin-web | export | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0892 | Comms and ops | admin-web | export | detail | success | N/A | N/A: export is a single catalog/action screen; it has no detail route or detail state. | none | none |
| 0893 | Comms and ops | admin-web | export | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0894 | Comms and ops | admin-web | export | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0895 | Comms and ops | admin-web | export | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0896 | Comms and ops | admin-web | export | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0897 | Comms and ops | admin-web | export | create | error | RED | Not yet walked on this branch. | pending | none |
| 0898 | Comms and ops | admin-web | export | create | success | GREEN | SPINE: ran the real Tenants CSV export and verified the exported-success state after the browser download completed. Ops spine walk: 6 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-export-create-success-light.png`; `docs/audit/captures/2026-12-01/comms-admin-export-create-success-dark.png` | none |
| 0899 | Comms and ops | admin-web | export | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0900 | Comms and ops | admin-web | export | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0901 | Comms and ops | admin-web | export | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0902 | Comms and ops | admin-web | export | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0903 | Comms and ops | admin-web | export | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0904 | Comms and ops | admin-web | export | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0905 | Comms and ops | admin-web | export | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0906 | Comms and ops | admin-web | export | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0907 | Comms and ops | admin-web | export | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0908 | Comms and ops | admin-web | export | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0909 | Comms and ops | admin-web | export | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0910 | Comms and ops | admin-web | export | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0911 | Comms and ops | admin-web | export | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0912 | Comms and ops | admin-web | export | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0913 | Comms and ops | admin-web | export | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0914 | Comms and ops | admin-web | export | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0915 | Comms and ops | admin-web | export | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0916 | Comms and ops | admin-web | export | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0917 | Comms and ops | admin-web | export | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0918 | Comms and ops | admin-web | export | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0919 | Comms and ops | admin-web | export | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0920 | Comms and ops | admin-web | export | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0921 | Comms and ops | admin-web | export | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0922 | Comms and ops | admin-web | export | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0923 | Comms and ops | admin-web | export | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0924 | Comms and ops | admin-web | export | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0925 | Comms and ops | admin-web | dashboard | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0926 | Comms and ops | admin-web | dashboard | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0927 | Comms and ops | admin-web | dashboard | list | error | RED | Not yet walked on this branch. | pending | none |
| 0928 | Comms and ops | admin-web | dashboard | list | success | GREEN | SPINE: opened the dashboard and verified its server-fed building, money, bills and complaint sections render. Ops spine walk: 6 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-dashboard-list-success-light.png`; `docs/audit/captures/2026-12-01/comms-admin-dashboard-list-success-dark.png` | none |
| 0929 | Comms and ops | admin-web | dashboard | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0930 | Comms and ops | admin-web | dashboard | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0931 | Comms and ops | admin-web | dashboard | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0932 | Comms and ops | admin-web | dashboard | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0933 | Comms and ops | admin-web | dashboard | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0934 | Comms and ops | admin-web | dashboard | detail | success | N/A | N/A: dashboard is a single aggregate screen; it has no detail route or detail state. | none | none |
| 0935 | Comms and ops | admin-web | dashboard | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0936 | Comms and ops | admin-web | dashboard | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0937 | Comms and ops | admin-web | dashboard | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0938 | Comms and ops | admin-web | dashboard | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0939 | Comms and ops | admin-web | dashboard | create | error | RED | Not yet walked on this branch. | pending | none |
| 0940 | Comms and ops | admin-web | dashboard | create | success | N/A | N/A: dashboard is read-only server aggregation; it has no create flow. | none | none |
| 0941 | Comms and ops | admin-web | dashboard | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0942 | Comms and ops | admin-web | dashboard | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0943 | Comms and ops | admin-web | dashboard | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0944 | Comms and ops | admin-web | dashboard | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0945 | Comms and ops | admin-web | dashboard | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0946 | Comms and ops | admin-web | dashboard | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0947 | Comms and ops | admin-web | dashboard | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0948 | Comms and ops | admin-web | dashboard | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0949 | Comms and ops | admin-web | dashboard | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0950 | Comms and ops | admin-web | dashboard | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0951 | Comms and ops | admin-web | dashboard | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0952 | Comms and ops | admin-web | dashboard | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0953 | Comms and ops | admin-web | dashboard | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0954 | Comms and ops | admin-web | dashboard | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0955 | Comms and ops | admin-web | dashboard | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0956 | Comms and ops | admin-web | dashboard | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0957 | Comms and ops | admin-web | dashboard | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 0958 | Comms and ops | admin-web | dashboard | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 0959 | Comms and ops | admin-web | dashboard | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 0960 | Comms and ops | admin-web | dashboard | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 0961 | Comms and ops | admin-web | dashboard | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 0962 | Comms and ops | admin-web | dashboard | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 0963 | Comms and ops | admin-web | dashboard | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 0964 | Comms and ops | admin-web | dashboard | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 0965 | Comms and ops | admin-web | dashboard | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 0966 | Comms and ops | admin-web | dashboard | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 0967 | Comms and ops | admin-web | settings | list | empty | RED | Not yet walked on this branch. | pending | none |
| 0968 | Comms and ops | admin-web | settings | list | loading | RED | Not yet walked on this branch. | pending | none |
| 0969 | Comms and ops | admin-web | settings | list | error | RED | Not yet walked on this branch. | pending | none |
| 0970 | Comms and ops | admin-web | settings | list | success | GREEN | SPINE: opened Settings and verified the settings categories and save controls render without mutating configuration. Ops spine walk: 6 passed, 0 failed; Playwright chromium: 27 passed. | `docs/audit/captures/2026-12-01/comms-admin-settings-list-success-light.png`; `docs/audit/captures/2026-12-01/comms-admin-settings-list-success-dark.png` | none |
| 0971 | Comms and ops | admin-web | settings | list | partial | RED | Not yet walked on this branch. | pending | none |
| 0972 | Comms and ops | admin-web | settings | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 0973 | Comms and ops | admin-web | settings | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 0974 | Comms and ops | admin-web | settings | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 0975 | Comms and ops | admin-web | settings | detail | error | RED | Not yet walked on this branch. | pending | none |
| 0976 | Comms and ops | admin-web | settings | detail | success | N/A | N/A: settings is a single categorized form surface; it has no detail route or detail state. | none | none |
| 0977 | Comms and ops | admin-web | settings | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 0978 | Comms and ops | admin-web | settings | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 0979 | Comms and ops | admin-web | settings | create | empty | RED | Not yet walked on this branch. | pending | none |
| 0980 | Comms and ops | admin-web | settings | create | loading | RED | Not yet walked on this branch. | pending | none |
| 0981 | Comms and ops | admin-web | settings | create | error | RED | Not yet walked on this branch. | pending | none |
| 0982 | Comms and ops | admin-web | settings | create | success | N/A | N/A: settings edits existing configuration; it has no create flow. | none | none |
| 0983 | Comms and ops | admin-web | settings | create | partial | RED | Not yet walked on this branch. | pending | none |
| 0984 | Comms and ops | admin-web | settings | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 0985 | Comms and ops | admin-web | settings | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 0986 | Comms and ops | admin-web | settings | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 0987 | Comms and ops | admin-web | settings | edit | error | RED | Not yet walked on this branch. | pending | none |
| 0988 | Comms and ops | admin-web | settings | edit | success | RED | Not yet walked on this branch. | pending | none |
| 0989 | Comms and ops | admin-web | settings | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 0990 | Comms and ops | admin-web | settings | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 0991 | Comms and ops | admin-web | settings | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 0992 | Comms and ops | admin-web | settings | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 0993 | Comms and ops | admin-web | settings | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 0994 | Comms and ops | admin-web | settings | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 0995 | Comms and ops | admin-web | settings | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 0996 | Comms and ops | admin-web | settings | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 0997 | Comms and ops | admin-web | settings | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 0998 | Comms and ops | admin-web | settings | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 0999 | Comms and ops | admin-web | settings | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1000 | Comms and ops | admin-web | settings | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1001 | Comms and ops | admin-web | settings | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1002 | Comms and ops | admin-web | settings | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1003 | Comms and ops | admin-web | settings | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1004 | Comms and ops | admin-web | settings | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1005 | Comms and ops | admin-web | settings | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1006 | Comms and ops | admin-web | settings | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1007 | Comms and ops | admin-web | settings | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1008 | Comms and ops | admin-web | settings | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1009 | Portal | flutter-tenant | home | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1010 | Portal | flutter-tenant | home | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1011 | Portal | flutter-tenant | home | list | error | RED | Not yet walked on this branch. | pending | none |
| 1012 | Portal | flutter-tenant | home | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real home screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-home-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-home-list-success-dark.png` | none |
| 1013 | Portal | flutter-tenant | home | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1014 | Portal | flutter-tenant | home | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1015 | Portal | flutter-tenant | home | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1016 | Portal | flutter-tenant | home | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1017 | Portal | flutter-tenant | home | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1018 | Portal | flutter-tenant | home | detail | success | N/A | N/A: tenant home is a single aggregate dashboard; it has no detail route or detail state. | none | none |
| 1019 | Portal | flutter-tenant | home | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1020 | Portal | flutter-tenant | home | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1021 | Portal | flutter-tenant | home | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1022 | Portal | flutter-tenant | home | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1023 | Portal | flutter-tenant | home | create | error | RED | Not yet walked on this branch. | pending | none |
| 1024 | Portal | flutter-tenant | home | create | success | N/A | N/A: tenant home is read-only server aggregation; it has no create flow. | none | none |
| 1025 | Portal | flutter-tenant | home | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1026 | Portal | flutter-tenant | home | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1027 | Portal | flutter-tenant | home | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1028 | Portal | flutter-tenant | home | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1029 | Portal | flutter-tenant | home | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1030 | Portal | flutter-tenant | home | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1031 | Portal | flutter-tenant | home | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1032 | Portal | flutter-tenant | home | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1033 | Portal | flutter-tenant | home | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1034 | Portal | flutter-tenant | home | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1035 | Portal | flutter-tenant | home | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1036 | Portal | flutter-tenant | home | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1037 | Portal | flutter-tenant | home | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1038 | Portal | flutter-tenant | home | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1039 | Portal | flutter-tenant | home | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1040 | Portal | flutter-tenant | home | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1041 | Portal | flutter-tenant | home | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1042 | Portal | flutter-tenant | home | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1043 | Portal | flutter-tenant | home | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1044 | Portal | flutter-tenant | home | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1045 | Portal | flutter-tenant | home | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1046 | Portal | flutter-tenant | home | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1047 | Portal | flutter-tenant | home | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1048 | Portal | flutter-tenant | home | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1049 | Portal | flutter-tenant | home | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1050 | Portal | flutter-tenant | home | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1051 | Portal | flutter-tenant | invoices | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1052 | Portal | flutter-tenant | invoices | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1053 | Portal | flutter-tenant | invoices | list | error | RED | Not yet walked on this branch. | pending | none |
| 1054 | Portal | flutter-tenant | invoices | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real invoices screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-invoices-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-invoices-list-success-dark.png` | none |
| 1055 | Portal | flutter-tenant | invoices | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1056 | Portal | flutter-tenant | invoices | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1057 | Portal | flutter-tenant | invoices | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1058 | Portal | flutter-tenant | invoices | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1059 | Portal | flutter-tenant | invoices | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1060 | Portal | flutter-tenant | invoices | detail | success | GREEN | SPINE: signed in as the seeded tenant, deep-linked to a real server invoice detail route, and verified the invoice detail screen stayed on that server invoice in both themes. Portal invoice detail walk: 4 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-invoice-detail-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-invoice-detail-success-dark.png` | none |
| 1061 | Portal | flutter-tenant | invoices | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1062 | Portal | flutter-tenant | invoices | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1063 | Portal | flutter-tenant | invoices | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1064 | Portal | flutter-tenant | invoices | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1065 | Portal | flutter-tenant | invoices | create | error | RED | Not yet walked on this branch. | pending | none |
| 1066 | Portal | flutter-tenant | invoices | create | success | N/A | N/A: tenants cannot create invoices; invoice creation is an admin-only money flow already covered on admin-web. | none | none |
| 1067 | Portal | flutter-tenant | invoices | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1068 | Portal | flutter-tenant | invoices | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1069 | Portal | flutter-tenant | invoices | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1070 | Portal | flutter-tenant | invoices | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1071 | Portal | flutter-tenant | invoices | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1072 | Portal | flutter-tenant | invoices | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1073 | Portal | flutter-tenant | invoices | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1074 | Portal | flutter-tenant | invoices | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1075 | Portal | flutter-tenant | invoices | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1076 | Portal | flutter-tenant | invoices | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1077 | Portal | flutter-tenant | invoices | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1078 | Portal | flutter-tenant | invoices | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1079 | Portal | flutter-tenant | invoices | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1080 | Portal | flutter-tenant | invoices | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1081 | Portal | flutter-tenant | invoices | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1082 | Portal | flutter-tenant | invoices | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1083 | Portal | flutter-tenant | invoices | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1084 | Portal | flutter-tenant | invoices | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1085 | Portal | flutter-tenant | invoices | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1086 | Portal | flutter-tenant | invoices | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1087 | Portal | flutter-tenant | invoices | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1088 | Portal | flutter-tenant | invoices | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1089 | Portal | flutter-tenant | invoices | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1090 | Portal | flutter-tenant | invoices | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1091 | Portal | flutter-tenant | invoices | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1092 | Portal | flutter-tenant | invoices | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1093 | Portal | flutter-tenant | payments | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1094 | Portal | flutter-tenant | payments | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1095 | Portal | flutter-tenant | payments | list | error | RED | Not yet walked on this branch. | pending | none |
| 1096 | Portal | flutter-tenant | payments | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real payments screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-payments-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-payments-list-success-dark.png` | none |
| 1097 | Portal | flutter-tenant | payments | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1098 | Portal | flutter-tenant | payments | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1099 | Portal | flutter-tenant | payments | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1100 | Portal | flutter-tenant | payments | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1101 | Portal | flutter-tenant | payments | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1102 | Portal | flutter-tenant | payments | detail | success | GREEN | SPINE: opened the server-issued latest receipt after the real UTR submission and verified server truth for tenant, room, invoice, method, type, UTR, amount and pending-verification status. Portal payment happy walk: 3 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-payment-create-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-payment-create-success-dark.png` | none |
| 1103 | Portal | flutter-tenant | payments | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1104 | Portal | flutter-tenant | payments | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1105 | Portal | flutter-tenant | payments | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1106 | Portal | flutter-tenant | payments | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1107 | Portal | flutter-tenant | payments | create | error | RED | Not yet walked on this branch. | pending | none |
| 1108 | Portal | flutter-tenant | payments | create | success | GREEN | SPINE: submitted a real unique UPI UTR through the Flutter Web payment form, verified the server-written pending payment row, and captured the issued receipt state. Portal payment happy walk: 3 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-payment-create-filled-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-payment-create-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-payment-create-success-dark.png` | none |
| 1109 | Portal | flutter-tenant | payments | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1110 | Portal | flutter-tenant | payments | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1111 | Portal | flutter-tenant | payments | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1112 | Portal | flutter-tenant | payments | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1113 | Portal | flutter-tenant | payments | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1114 | Portal | flutter-tenant | payments | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1115 | Portal | flutter-tenant | payments | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1116 | Portal | flutter-tenant | payments | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1117 | Portal | flutter-tenant | payments | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1118 | Portal | flutter-tenant | payments | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1119 | Portal | flutter-tenant | payments | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1120 | Portal | flutter-tenant | payments | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1121 | Portal | flutter-tenant | payments | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1122 | Portal | flutter-tenant | payments | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1123 | Portal | flutter-tenant | payments | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1124 | Portal | flutter-tenant | payments | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1125 | Portal | flutter-tenant | payments | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1126 | Portal | flutter-tenant | payments | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1127 | Portal | flutter-tenant | payments | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1128 | Portal | flutter-tenant | payments | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1129 | Portal | flutter-tenant | payments | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1130 | Portal | flutter-tenant | payments | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1131 | Portal | flutter-tenant | payments | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1132 | Portal | flutter-tenant | payments | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1133 | Portal | flutter-tenant | payments | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1134 | Portal | flutter-tenant | payments | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1135 | Portal | flutter-tenant | visitors | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1136 | Portal | flutter-tenant | visitors | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1137 | Portal | flutter-tenant | visitors | list | error | RED | Not yet walked on this branch. | pending | none |
| 1138 | Portal | flutter-tenant | visitors | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real visitors screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-visitors-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-visitors-list-success-dark.png` | none |
| 1139 | Portal | flutter-tenant | visitors | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1140 | Portal | flutter-tenant | visitors | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1141 | Portal | flutter-tenant | visitors | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1142 | Portal | flutter-tenant | visitors | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1143 | Portal | flutter-tenant | visitors | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1144 | Portal | flutter-tenant | visitors | detail | success | GREEN | SPINE: walked tenant visitors Register from the tenant tab into the server-created visitor status detail surface in both themes; server visitor truth verified. Tenant visitors happy walk: 4 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-visitors-detail-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-visitors-detail-success-dark.png` | none |
| 1145 | Portal | flutter-tenant | visitors | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1146 | Portal | flutter-tenant | visitors | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1147 | Portal | flutter-tenant | visitors | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1148 | Portal | flutter-tenant | visitors | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1149 | Portal | flutter-tenant | visitors | create | error | RED | Not yet walked on this branch. | pending | none |
| 1150 | Portal | flutter-tenant | visitors | create | success | GREEN | SPINE: walked tenant visitors Register create flow from the tenant tab in both themes; server visitor truth verified. Tenant visitors happy walk: 4 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-visitors-create-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-visitors-detail-success-dark.png` | none |
| 1151 | Portal | flutter-tenant | visitors | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1152 | Portal | flutter-tenant | visitors | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1153 | Portal | flutter-tenant | visitors | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1154 | Portal | flutter-tenant | visitors | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1155 | Portal | flutter-tenant | visitors | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1156 | Portal | flutter-tenant | visitors | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1157 | Portal | flutter-tenant | visitors | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1158 | Portal | flutter-tenant | visitors | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1159 | Portal | flutter-tenant | visitors | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1160 | Portal | flutter-tenant | visitors | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1161 | Portal | flutter-tenant | visitors | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1162 | Portal | flutter-tenant | visitors | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1163 | Portal | flutter-tenant | visitors | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1164 | Portal | flutter-tenant | visitors | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1165 | Portal | flutter-tenant | visitors | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1166 | Portal | flutter-tenant | visitors | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1167 | Portal | flutter-tenant | visitors | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1168 | Portal | flutter-tenant | visitors | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1169 | Portal | flutter-tenant | visitors | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1170 | Portal | flutter-tenant | visitors | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1171 | Portal | flutter-tenant | visitors | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1172 | Portal | flutter-tenant | visitors | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1173 | Portal | flutter-tenant | visitors | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1174 | Portal | flutter-tenant | visitors | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1175 | Portal | flutter-tenant | visitors | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1176 | Portal | flutter-tenant | visitors | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1177 | Portal | flutter-tenant | leaves | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1178 | Portal | flutter-tenant | leaves | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1179 | Portal | flutter-tenant | leaves | list | error | RED | Not yet walked on this branch. | pending | none |
| 1180 | Portal | flutter-tenant | leaves | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real leaves screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-leaves-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-leaves-list-success-dark.png` | none |
| 1181 | Portal | flutter-tenant | leaves | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1182 | Portal | flutter-tenant | leaves | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1183 | Portal | flutter-tenant | leaves | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1184 | Portal | flutter-tenant | leaves | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1185 | Portal | flutter-tenant | leaves | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1186 | Portal | flutter-tenant | leaves | detail | success | N/A | N/A: tenant leave applications render inline on the leave list; the portal has no leave detail route or detail state. | none | none |
| 1187 | Portal | flutter-tenant | leaves | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1188 | Portal | flutter-tenant | leaves | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1189 | Portal | flutter-tenant | leaves | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1190 | Portal | flutter-tenant | leaves | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1191 | Portal | flutter-tenant | leaves | create | error | RED | Not yet walked on this branch. | pending | none |
| 1192 | Portal | flutter-tenant | leaves | create | success | GREEN | SPINE: applied for real leave through the Flutter Web bottom-sheet form, verified the server-written pending leave row, and captured the resulting resident list state. Portal leave happy walk: 3 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-leave-create-filled-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-leave-create-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-leave-create-success-dark.png` | none |
| 1193 | Portal | flutter-tenant | leaves | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1194 | Portal | flutter-tenant | leaves | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1195 | Portal | flutter-tenant | leaves | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1196 | Portal | flutter-tenant | leaves | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1197 | Portal | flutter-tenant | leaves | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1198 | Portal | flutter-tenant | leaves | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1199 | Portal | flutter-tenant | leaves | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1200 | Portal | flutter-tenant | leaves | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1201 | Portal | flutter-tenant | leaves | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1202 | Portal | flutter-tenant | leaves | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1203 | Portal | flutter-tenant | leaves | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1204 | Portal | flutter-tenant | leaves | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1205 | Portal | flutter-tenant | leaves | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1206 | Portal | flutter-tenant | leaves | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1207 | Portal | flutter-tenant | leaves | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1208 | Portal | flutter-tenant | leaves | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1209 | Portal | flutter-tenant | leaves | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1210 | Portal | flutter-tenant | leaves | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1211 | Portal | flutter-tenant | leaves | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1212 | Portal | flutter-tenant | leaves | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1213 | Portal | flutter-tenant | leaves | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1214 | Portal | flutter-tenant | leaves | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1215 | Portal | flutter-tenant | leaves | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1216 | Portal | flutter-tenant | leaves | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1217 | Portal | flutter-tenant | leaves | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1218 | Portal | flutter-tenant | leaves | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1219 | Portal | flutter-tenant | attendance | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1220 | Portal | flutter-tenant | attendance | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1221 | Portal | flutter-tenant | attendance | list | error | RED | Not yet walked on this branch. | pending | none |
| 1222 | Portal | flutter-tenant | attendance | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real attendance screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-attendance-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-attendance-list-success-dark.png` | none |
| 1223 | Portal | flutter-tenant | attendance | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1224 | Portal | flutter-tenant | attendance | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1225 | Portal | flutter-tenant | attendance | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1226 | Portal | flutter-tenant | attendance | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1227 | Portal | flutter-tenant | attendance | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1228 | Portal | flutter-tenant | attendance | detail | success | N/A | N/A: attendance records render inline in grouped history; the portal has no attendance detail route or detail state. | none | none |
| 1229 | Portal | flutter-tenant | attendance | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1230 | Portal | flutter-tenant | attendance | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1231 | Portal | flutter-tenant | attendance | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1232 | Portal | flutter-tenant | attendance | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1233 | Portal | flutter-tenant | attendance | create | error | RED | Not yet walked on this branch. | pending | none |
| 1234 | Portal | flutter-tenant | attendance | create | success | GREEN | SPINE: walked tenant self check-in create flow in both themes with server attendance truth verified. The local API was explicitly run with PG_TIMEZONE=UTC for this proof because the real IST check-in window was closed at the midnight run hour; no production or money state was touched. Portal attendance happy walk: 3 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-attendance-create-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-attendance-create-success-dark.png` | none |
| 1235 | Portal | flutter-tenant | attendance | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1236 | Portal | flutter-tenant | attendance | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1237 | Portal | flutter-tenant | attendance | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1238 | Portal | flutter-tenant | attendance | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1239 | Portal | flutter-tenant | attendance | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1240 | Portal | flutter-tenant | attendance | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1241 | Portal | flutter-tenant | attendance | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1242 | Portal | flutter-tenant | attendance | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1243 | Portal | flutter-tenant | attendance | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1244 | Portal | flutter-tenant | attendance | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1245 | Portal | flutter-tenant | attendance | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1246 | Portal | flutter-tenant | attendance | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1247 | Portal | flutter-tenant | attendance | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1248 | Portal | flutter-tenant | attendance | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1249 | Portal | flutter-tenant | attendance | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1250 | Portal | flutter-tenant | attendance | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1251 | Portal | flutter-tenant | attendance | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1252 | Portal | flutter-tenant | attendance | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1253 | Portal | flutter-tenant | attendance | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1254 | Portal | flutter-tenant | attendance | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1255 | Portal | flutter-tenant | attendance | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1256 | Portal | flutter-tenant | attendance | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1257 | Portal | flutter-tenant | attendance | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1258 | Portal | flutter-tenant | attendance | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1259 | Portal | flutter-tenant | attendance | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1260 | Portal | flutter-tenant | attendance | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1261 | Portal | flutter-tenant | complaints | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1262 | Portal | flutter-tenant | complaints | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1263 | Portal | flutter-tenant | complaints | list | error | RED | Not yet walked on this branch. | pending | none |
| 1264 | Portal | flutter-tenant | complaints | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real complaints screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-complaints-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-complaints-list-success-dark.png` | none |
| 1265 | Portal | flutter-tenant | complaints | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1266 | Portal | flutter-tenant | complaints | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1267 | Portal | flutter-tenant | complaints | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1268 | Portal | flutter-tenant | complaints | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1269 | Portal | flutter-tenant | complaints | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1270 | Portal | flutter-tenant | complaints | detail | success | GREEN | SPINE: opened the server-created complaint detail route and verified it stayed on the complaint detail screen. Portal complaint happy walk: 3 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-complaint-detail-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-complaint-detail-success-dark.png` | none |
| 1271 | Portal | flutter-tenant | complaints | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1272 | Portal | flutter-tenant | complaints | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1273 | Portal | flutter-tenant | complaints | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1274 | Portal | flutter-tenant | complaints | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1275 | Portal | flutter-tenant | complaints | create | error | RED | Not yet walked on this branch. | pending | none |
| 1276 | Portal | flutter-tenant | complaints | create | success | GREEN | SPINE: raised a real complaint through the Flutter Web bottom-sheet form, verified it in server truth, and captured the resulting list state. Portal complaint happy walk: 3 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-complaint-create-filled-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-complaint-create-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-complaint-create-success-dark.png` | none |
| 1277 | Portal | flutter-tenant | complaints | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1278 | Portal | flutter-tenant | complaints | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1279 | Portal | flutter-tenant | complaints | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1280 | Portal | flutter-tenant | complaints | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1281 | Portal | flutter-tenant | complaints | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1282 | Portal | flutter-tenant | complaints | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1283 | Portal | flutter-tenant | complaints | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1284 | Portal | flutter-tenant | complaints | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1285 | Portal | flutter-tenant | complaints | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1286 | Portal | flutter-tenant | complaints | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1287 | Portal | flutter-tenant | complaints | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1288 | Portal | flutter-tenant | complaints | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1289 | Portal | flutter-tenant | complaints | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1290 | Portal | flutter-tenant | complaints | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1291 | Portal | flutter-tenant | complaints | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1292 | Portal | flutter-tenant | complaints | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1293 | Portal | flutter-tenant | complaints | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1294 | Portal | flutter-tenant | complaints | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1295 | Portal | flutter-tenant | complaints | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1296 | Portal | flutter-tenant | complaints | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1297 | Portal | flutter-tenant | complaints | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1298 | Portal | flutter-tenant | complaints | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1299 | Portal | flutter-tenant | complaints | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1300 | Portal | flutter-tenant | complaints | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1301 | Portal | flutter-tenant | complaints | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1302 | Portal | flutter-tenant | complaints | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1303 | Portal | flutter-tenant | services | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1304 | Portal | flutter-tenant | services | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1305 | Portal | flutter-tenant | services | list | error | RED | Not yet walked on this branch. | pending | none |
| 1306 | Portal | flutter-tenant | services | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real services screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-services-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-services-list-success-dark.png` | none |
| 1307 | Portal | flutter-tenant | services | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1308 | Portal | flutter-tenant | services | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1309 | Portal | flutter-tenant | services | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1310 | Portal | flutter-tenant | services | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1311 | Portal | flutter-tenant | services | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1312 | Portal | flutter-tenant | services | detail | success | N/A | N/A: service status renders inline on the services list; the portal has no service detail route or detail state. | none | none |
| 1313 | Portal | flutter-tenant | services | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1314 | Portal | flutter-tenant | services | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1315 | Portal | flutter-tenant | services | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1316 | Portal | flutter-tenant | services | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1317 | Portal | flutter-tenant | services | create | error | RED | Not yet walked on this branch. | pending | none |
| 1318 | Portal | flutter-tenant | services | create | success | N/A | N/A: tenants cannot create service records; the resident action is reporting a complaint, which is covered in the complaints flow. | none | none |
| 1319 | Portal | flutter-tenant | services | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1320 | Portal | flutter-tenant | services | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1321 | Portal | flutter-tenant | services | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1322 | Portal | flutter-tenant | services | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1323 | Portal | flutter-tenant | services | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1324 | Portal | flutter-tenant | services | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1325 | Portal | flutter-tenant | services | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1326 | Portal | flutter-tenant | services | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1327 | Portal | flutter-tenant | services | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1328 | Portal | flutter-tenant | services | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1329 | Portal | flutter-tenant | services | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1330 | Portal | flutter-tenant | services | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1331 | Portal | flutter-tenant | services | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1332 | Portal | flutter-tenant | services | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1333 | Portal | flutter-tenant | services | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1334 | Portal | flutter-tenant | services | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1335 | Portal | flutter-tenant | services | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1336 | Portal | flutter-tenant | services | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1337 | Portal | flutter-tenant | services | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1338 | Portal | flutter-tenant | services | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1339 | Portal | flutter-tenant | services | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1340 | Portal | flutter-tenant | services | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1341 | Portal | flutter-tenant | services | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1342 | Portal | flutter-tenant | services | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1343 | Portal | flutter-tenant | services | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1344 | Portal | flutter-tenant | services | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1345 | Portal | flutter-tenant | electricity | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1346 | Portal | flutter-tenant | electricity | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1347 | Portal | flutter-tenant | electricity | list | error | RED | Not yet walked on this branch. | pending | none |
| 1348 | Portal | flutter-tenant | electricity | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real electricity screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-electricity-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-electricity-list-success-dark.png` | none |
| 1349 | Portal | flutter-tenant | electricity | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1350 | Portal | flutter-tenant | electricity | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1351 | Portal | flutter-tenant | electricity | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1352 | Portal | flutter-tenant | electricity | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1353 | Portal | flutter-tenant | electricity | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1354 | Portal | flutter-tenant | electricity | detail | success | N/A | N/A: electricity usage and bills render inline on the electricity screen; the portal has no electricity detail route or detail state. | none | none |
| 1355 | Portal | flutter-tenant | electricity | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1356 | Portal | flutter-tenant | electricity | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1357 | Portal | flutter-tenant | electricity | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1358 | Portal | flutter-tenant | electricity | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1359 | Portal | flutter-tenant | electricity | create | error | RED | Not yet walked on this branch. | pending | none |
| 1360 | Portal | flutter-tenant | electricity | create | success | N/A | N/A: tenants cannot create electricity meters, readings or bills; those are admin/server-owned records. | none | none |
| 1361 | Portal | flutter-tenant | electricity | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1362 | Portal | flutter-tenant | electricity | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1363 | Portal | flutter-tenant | electricity | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1364 | Portal | flutter-tenant | electricity | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1365 | Portal | flutter-tenant | electricity | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1366 | Portal | flutter-tenant | electricity | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1367 | Portal | flutter-tenant | electricity | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1368 | Portal | flutter-tenant | electricity | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1369 | Portal | flutter-tenant | electricity | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1370 | Portal | flutter-tenant | electricity | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1371 | Portal | flutter-tenant | electricity | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1372 | Portal | flutter-tenant | electricity | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1373 | Portal | flutter-tenant | electricity | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1374 | Portal | flutter-tenant | electricity | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1375 | Portal | flutter-tenant | electricity | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1376 | Portal | flutter-tenant | electricity | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1377 | Portal | flutter-tenant | electricity | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1378 | Portal | flutter-tenant | electricity | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1379 | Portal | flutter-tenant | electricity | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1380 | Portal | flutter-tenant | electricity | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1381 | Portal | flutter-tenant | electricity | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1382 | Portal | flutter-tenant | electricity | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1383 | Portal | flutter-tenant | electricity | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1384 | Portal | flutter-tenant | electricity | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1385 | Portal | flutter-tenant | electricity | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1386 | Portal | flutter-tenant | electricity | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1387 | Portal | flutter-tenant | meals | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1388 | Portal | flutter-tenant | meals | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1389 | Portal | flutter-tenant | meals | list | error | RED | Not yet walked on this branch. | pending | none |
| 1390 | Portal | flutter-tenant | meals | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real meals screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-meals-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-meals-list-success-dark.png` | none |
| 1391 | Portal | flutter-tenant | meals | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1392 | Portal | flutter-tenant | meals | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1393 | Portal | flutter-tenant | meals | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1394 | Portal | flutter-tenant | meals | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1395 | Portal | flutter-tenant | meals | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1396 | Portal | flutter-tenant | meals | detail | success | N/A | N/A: daily menu and feedback render inline on the meals screen; the portal has no meal detail route or detail state. | none | none |
| 1397 | Portal | flutter-tenant | meals | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1398 | Portal | flutter-tenant | meals | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1399 | Portal | flutter-tenant | meals | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1400 | Portal | flutter-tenant | meals | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1401 | Portal | flutter-tenant | meals | create | error | RED | Not yet walked on this branch. | pending | none |
| 1402 | Portal | flutter-tenant | meals | create | success | GREEN | SPINE: walked tenant meal feedback create flow with server-verified lunch feedback in both themes. Portal meal feedback happy walk: 3 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-meals-create-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-meals-create-success-dark.png` | none |
| 1403 | Portal | flutter-tenant | meals | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1404 | Portal | flutter-tenant | meals | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1405 | Portal | flutter-tenant | meals | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1406 | Portal | flutter-tenant | meals | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1407 | Portal | flutter-tenant | meals | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1408 | Portal | flutter-tenant | meals | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1409 | Portal | flutter-tenant | meals | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1410 | Portal | flutter-tenant | meals | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1411 | Portal | flutter-tenant | meals | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1412 | Portal | flutter-tenant | meals | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1413 | Portal | flutter-tenant | meals | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1414 | Portal | flutter-tenant | meals | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1415 | Portal | flutter-tenant | meals | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1416 | Portal | flutter-tenant | meals | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1417 | Portal | flutter-tenant | meals | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1418 | Portal | flutter-tenant | meals | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1419 | Portal | flutter-tenant | meals | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1420 | Portal | flutter-tenant | meals | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1421 | Portal | flutter-tenant | meals | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1422 | Portal | flutter-tenant | meals | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1423 | Portal | flutter-tenant | meals | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1424 | Portal | flutter-tenant | meals | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1425 | Portal | flutter-tenant | meals | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1426 | Portal | flutter-tenant | meals | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1427 | Portal | flutter-tenant | meals | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1428 | Portal | flutter-tenant | meals | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1429 | Portal | flutter-tenant | notices | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1430 | Portal | flutter-tenant | notices | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1431 | Portal | flutter-tenant | notices | list | error | RED | Not yet walked on this branch. | pending | none |
| 1432 | Portal | flutter-tenant | notices | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real notices screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-notices-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-notices-list-success-dark.png` | none |
| 1433 | Portal | flutter-tenant | notices | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1434 | Portal | flutter-tenant | notices | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1435 | Portal | flutter-tenant | notices | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1436 | Portal | flutter-tenant | notices | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1437 | Portal | flutter-tenant | notices | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1438 | Portal | flutter-tenant | notices | detail | success | GREEN | SPINE: walked tenant notice row to its detail dialog in both themes. Portal notice detail walk: 4 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-notice-detail-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-notice-detail-success-dark.png` | none |
| 1439 | Portal | flutter-tenant | notices | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1440 | Portal | flutter-tenant | notices | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1441 | Portal | flutter-tenant | notices | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1442 | Portal | flutter-tenant | notices | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1443 | Portal | flutter-tenant | notices | create | error | RED | Not yet walked on this branch. | pending | none |
| 1444 | Portal | flutter-tenant | notices | create | success | N/A | N/A: tenants cannot create notices; notices are admin-published records. | none | none |
| 1445 | Portal | flutter-tenant | notices | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1446 | Portal | flutter-tenant | notices | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1447 | Portal | flutter-tenant | notices | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1448 | Portal | flutter-tenant | notices | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1449 | Portal | flutter-tenant | notices | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1450 | Portal | flutter-tenant | notices | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1451 | Portal | flutter-tenant | notices | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1452 | Portal | flutter-tenant | notices | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1453 | Portal | flutter-tenant | notices | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1454 | Portal | flutter-tenant | notices | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1455 | Portal | flutter-tenant | notices | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1456 | Portal | flutter-tenant | notices | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1457 | Portal | flutter-tenant | notices | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1458 | Portal | flutter-tenant | notices | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1459 | Portal | flutter-tenant | notices | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1460 | Portal | flutter-tenant | notices | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1461 | Portal | flutter-tenant | notices | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1462 | Portal | flutter-tenant | notices | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1463 | Portal | flutter-tenant | notices | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1464 | Portal | flutter-tenant | notices | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1465 | Portal | flutter-tenant | notices | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1466 | Portal | flutter-tenant | notices | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1467 | Portal | flutter-tenant | notices | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1468 | Portal | flutter-tenant | notices | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1469 | Portal | flutter-tenant | notices | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1470 | Portal | flutter-tenant | notices | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1471 | Portal | flutter-tenant | laundry | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1472 | Portal | flutter-tenant | laundry | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1473 | Portal | flutter-tenant | laundry | list | error | RED | Not yet walked on this branch. | pending | none |
| 1474 | Portal | flutter-tenant | laundry | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real laundry screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-laundry-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-laundry-list-success-dark.png` | none |
| 1475 | Portal | flutter-tenant | laundry | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1476 | Portal | flutter-tenant | laundry | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1477 | Portal | flutter-tenant | laundry | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1478 | Portal | flutter-tenant | laundry | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1479 | Portal | flutter-tenant | laundry | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1480 | Portal | flutter-tenant | laundry | detail | success | N/A | N/A: laundry bookings render inline on the laundry screen; the portal has no laundry detail route or detail state. | none | none |
| 1481 | Portal | flutter-tenant | laundry | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1482 | Portal | flutter-tenant | laundry | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1483 | Portal | flutter-tenant | laundry | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1484 | Portal | flutter-tenant | laundry | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1485 | Portal | flutter-tenant | laundry | create | error | RED | Not yet walked on this branch. | pending | none |
| 1486 | Portal | flutter-tenant | laundry | create | success | GREEN | SPINE: walked tenant laundry booking create flow with default tomorrow slot in both themes; server laundry booking truth verified. Portal laundry happy walk: 3 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-laundry-create-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-laundry-create-success-dark.png` | none |
| 1487 | Portal | flutter-tenant | laundry | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1488 | Portal | flutter-tenant | laundry | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1489 | Portal | flutter-tenant | laundry | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1490 | Portal | flutter-tenant | laundry | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1491 | Portal | flutter-tenant | laundry | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1492 | Portal | flutter-tenant | laundry | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1493 | Portal | flutter-tenant | laundry | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1494 | Portal | flutter-tenant | laundry | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1495 | Portal | flutter-tenant | laundry | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1496 | Portal | flutter-tenant | laundry | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1497 | Portal | flutter-tenant | laundry | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1498 | Portal | flutter-tenant | laundry | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1499 | Portal | flutter-tenant | laundry | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1500 | Portal | flutter-tenant | laundry | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1501 | Portal | flutter-tenant | laundry | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1502 | Portal | flutter-tenant | laundry | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1503 | Portal | flutter-tenant | laundry | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1504 | Portal | flutter-tenant | laundry | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1505 | Portal | flutter-tenant | laundry | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1506 | Portal | flutter-tenant | laundry | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1507 | Portal | flutter-tenant | laundry | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1508 | Portal | flutter-tenant | laundry | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1509 | Portal | flutter-tenant | laundry | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1510 | Portal | flutter-tenant | laundry | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1511 | Portal | flutter-tenant | laundry | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1512 | Portal | flutter-tenant | laundry | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1513 | Portal | flutter-tenant | washing-machines | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1514 | Portal | flutter-tenant | washing-machines | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1515 | Portal | flutter-tenant | washing-machines | list | error | RED | Not yet walked on this branch. | pending | none |
| 1516 | Portal | flutter-tenant | washing-machines | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real washing-machines screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-washing-machines-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-washing-machines-list-success-dark.png` | none |
| 1517 | Portal | flutter-tenant | washing-machines | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1518 | Portal | flutter-tenant | washing-machines | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1519 | Portal | flutter-tenant | washing-machines | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1520 | Portal | flutter-tenant | washing-machines | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1521 | Portal | flutter-tenant | washing-machines | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1522 | Portal | flutter-tenant | washing-machines | detail | success | N/A | N/A: washing-machine state renders inline on the machine list; the portal has no machine detail route or detail state. | none | none |
| 1523 | Portal | flutter-tenant | washing-machines | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1524 | Portal | flutter-tenant | washing-machines | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1525 | Portal | flutter-tenant | washing-machines | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1526 | Portal | flutter-tenant | washing-machines | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1527 | Portal | flutter-tenant | washing-machines | create | error | RED | Not yet walked on this branch. | pending | none |
| 1528 | Portal | flutter-tenant | washing-machines | create | success | GREEN | SPINE: walked tenant washing-machine claim flow as the resident machine-use create action in both themes; server machine state verified. Portal washing-machine happy walk: 3 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-washing-machine-create-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-washing-machine-create-success-dark.png` | none |
| 1529 | Portal | flutter-tenant | washing-machines | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1530 | Portal | flutter-tenant | washing-machines | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1531 | Portal | flutter-tenant | washing-machines | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1532 | Portal | flutter-tenant | washing-machines | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1533 | Portal | flutter-tenant | washing-machines | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1534 | Portal | flutter-tenant | washing-machines | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1535 | Portal | flutter-tenant | washing-machines | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1536 | Portal | flutter-tenant | washing-machines | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1537 | Portal | flutter-tenant | washing-machines | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1538 | Portal | flutter-tenant | washing-machines | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1539 | Portal | flutter-tenant | washing-machines | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1540 | Portal | flutter-tenant | washing-machines | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1541 | Portal | flutter-tenant | washing-machines | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1542 | Portal | flutter-tenant | washing-machines | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1543 | Portal | flutter-tenant | washing-machines | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1544 | Portal | flutter-tenant | washing-machines | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1545 | Portal | flutter-tenant | washing-machines | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1546 | Portal | flutter-tenant | washing-machines | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1547 | Portal | flutter-tenant | washing-machines | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1548 | Portal | flutter-tenant | washing-machines | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1549 | Portal | flutter-tenant | washing-machines | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1550 | Portal | flutter-tenant | washing-machines | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1551 | Portal | flutter-tenant | washing-machines | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1552 | Portal | flutter-tenant | washing-machines | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1553 | Portal | flutter-tenant | washing-machines | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1554 | Portal | flutter-tenant | washing-machines | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1555 | Portal | flutter-tenant | room | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1556 | Portal | flutter-tenant | room | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1557 | Portal | flutter-tenant | room | list | error | RED | Not yet walked on this branch. | pending | none |
| 1558 | Portal | flutter-tenant | room | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real room screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-room-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-room-list-success-dark.png` | none |
| 1559 | Portal | flutter-tenant | room | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1560 | Portal | flutter-tenant | room | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1561 | Portal | flutter-tenant | room | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1562 | Portal | flutter-tenant | room | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1563 | Portal | flutter-tenant | room | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1564 | Portal | flutter-tenant | room | detail | success | GREEN | SPINE: opened the tenant room detail surface as the primary room resource detail in both themes. Portal primary detail walk: 8 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-room-detail-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-room-detail-success-dark.png` | none |
| 1565 | Portal | flutter-tenant | room | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1566 | Portal | flutter-tenant | room | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1567 | Portal | flutter-tenant | room | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1568 | Portal | flutter-tenant | room | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1569 | Portal | flutter-tenant | room | create | error | RED | Not yet walked on this branch. | pending | none |
| 1570 | Portal | flutter-tenant | room | create | success | N/A | N/A: tenants cannot create rooms or bed assignments; those are admin-owned records. | none | none |
| 1571 | Portal | flutter-tenant | room | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1572 | Portal | flutter-tenant | room | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1573 | Portal | flutter-tenant | room | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1574 | Portal | flutter-tenant | room | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1575 | Portal | flutter-tenant | room | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1576 | Portal | flutter-tenant | room | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1577 | Portal | flutter-tenant | room | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1578 | Portal | flutter-tenant | room | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1579 | Portal | flutter-tenant | room | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1580 | Portal | flutter-tenant | room | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1581 | Portal | flutter-tenant | room | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1582 | Portal | flutter-tenant | room | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1583 | Portal | flutter-tenant | room | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1584 | Portal | flutter-tenant | room | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1585 | Portal | flutter-tenant | room | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1586 | Portal | flutter-tenant | room | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1587 | Portal | flutter-tenant | room | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1588 | Portal | flutter-tenant | room | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1589 | Portal | flutter-tenant | room | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1590 | Portal | flutter-tenant | room | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1591 | Portal | flutter-tenant | room | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1592 | Portal | flutter-tenant | room | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1593 | Portal | flutter-tenant | room | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1594 | Portal | flutter-tenant | room | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1595 | Portal | flutter-tenant | room | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1596 | Portal | flutter-tenant | room | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1597 | Portal | flutter-tenant | notifications | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1598 | Portal | flutter-tenant | notifications | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1599 | Portal | flutter-tenant | notifications | list | error | RED | Not yet walked on this branch. | pending | none |
| 1600 | Portal | flutter-tenant | notifications | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real notifications screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-notifications-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-notifications-list-success-dark.png` | none |
| 1601 | Portal | flutter-tenant | notifications | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1602 | Portal | flutter-tenant | notifications | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1603 | Portal | flutter-tenant | notifications | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1604 | Portal | flutter-tenant | notifications | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1605 | Portal | flutter-tenant | notifications | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1606 | Portal | flutter-tenant | notifications | detail | success | N/A | N/A: notifications deep-link to their target records; the portal has no notification detail route or detail state. | none | none |
| 1607 | Portal | flutter-tenant | notifications | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1608 | Portal | flutter-tenant | notifications | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1609 | Portal | flutter-tenant | notifications | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1610 | Portal | flutter-tenant | notifications | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1611 | Portal | flutter-tenant | notifications | create | error | RED | Not yet walked on this branch. | pending | none |
| 1612 | Portal | flutter-tenant | notifications | create | success | N/A | N/A: tenants cannot create admin notifications; they only receive and open them. | none | none |
| 1613 | Portal | flutter-tenant | notifications | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1614 | Portal | flutter-tenant | notifications | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1615 | Portal | flutter-tenant | notifications | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1616 | Portal | flutter-tenant | notifications | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1617 | Portal | flutter-tenant | notifications | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1618 | Portal | flutter-tenant | notifications | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1619 | Portal | flutter-tenant | notifications | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1620 | Portal | flutter-tenant | notifications | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1621 | Portal | flutter-tenant | notifications | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1622 | Portal | flutter-tenant | notifications | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1623 | Portal | flutter-tenant | notifications | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1624 | Portal | flutter-tenant | notifications | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1625 | Portal | flutter-tenant | notifications | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1626 | Portal | flutter-tenant | notifications | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1627 | Portal | flutter-tenant | notifications | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1628 | Portal | flutter-tenant | notifications | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1629 | Portal | flutter-tenant | notifications | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1630 | Portal | flutter-tenant | notifications | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1631 | Portal | flutter-tenant | notifications | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1632 | Portal | flutter-tenant | notifications | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1633 | Portal | flutter-tenant | notifications | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1634 | Portal | flutter-tenant | notifications | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1635 | Portal | flutter-tenant | notifications | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1636 | Portal | flutter-tenant | notifications | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1637 | Portal | flutter-tenant | notifications | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1638 | Portal | flutter-tenant | notifications | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1639 | Portal | flutter-tenant | profile | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1640 | Portal | flutter-tenant | profile | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1641 | Portal | flutter-tenant | profile | list | error | RED | Not yet walked on this branch. | pending | none |
| 1642 | Portal | flutter-tenant | profile | list | success | GREEN | SPINE: signed in as the seeded tenant on Flutter Web, deep-linked to the real profile screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Portal tenant spine walk: 64 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-profile-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-profile-list-success-dark.png` | none |
| 1643 | Portal | flutter-tenant | profile | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1644 | Portal | flutter-tenant | profile | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1645 | Portal | flutter-tenant | profile | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1646 | Portal | flutter-tenant | profile | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1647 | Portal | flutter-tenant | profile | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1648 | Portal | flutter-tenant | profile | detail | success | GREEN | SPINE: opened the tenant profile detail surface as the primary resident profile detail in both themes. Portal primary detail walk: 8 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-tenant-profile-detail-success-light.png`; `docs/audit/captures/2026-12-01/portal-tenant-profile-detail-success-dark.png` | none |
| 1649 | Portal | flutter-tenant | profile | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1650 | Portal | flutter-tenant | profile | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1651 | Portal | flutter-tenant | profile | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1652 | Portal | flutter-tenant | profile | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1653 | Portal | flutter-tenant | profile | create | error | RED | Not yet walked on this branch. | pending | none |
| 1654 | Portal | flutter-tenant | profile | create | success | N/A | N/A: a tenant profile is provisioned by admin; the resident portal has no profile create flow. | none | none |
| 1655 | Portal | flutter-tenant | profile | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1656 | Portal | flutter-tenant | profile | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1657 | Portal | flutter-tenant | profile | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1658 | Portal | flutter-tenant | profile | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1659 | Portal | flutter-tenant | profile | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1660 | Portal | flutter-tenant | profile | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1661 | Portal | flutter-tenant | profile | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1662 | Portal | flutter-tenant | profile | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1663 | Portal | flutter-tenant | profile | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1664 | Portal | flutter-tenant | profile | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1665 | Portal | flutter-tenant | profile | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1666 | Portal | flutter-tenant | profile | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1667 | Portal | flutter-tenant | profile | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1668 | Portal | flutter-tenant | profile | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1669 | Portal | flutter-tenant | profile | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1670 | Portal | flutter-tenant | profile | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1671 | Portal | flutter-tenant | profile | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1672 | Portal | flutter-tenant | profile | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1673 | Portal | flutter-tenant | profile | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1674 | Portal | flutter-tenant | profile | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1675 | Portal | flutter-tenant | profile | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1676 | Portal | flutter-tenant | profile | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1677 | Portal | flutter-tenant | profile | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1678 | Portal | flutter-tenant | profile | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1679 | Portal | flutter-tenant | profile | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1680 | Portal | flutter-tenant | profile | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1681 | Portal | flutter-guardian | ward-home | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1682 | Portal | flutter-guardian | ward-home | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1683 | Portal | flutter-guardian | ward-home | list | error | RED | Not yet walked on this branch. | pending | none |
| 1684 | Portal | flutter-guardian | ward-home | list | success | GREEN | SPINE: signed in through the Flutter Web portal, deep-linked to the real ward-home screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Guardian/visitor spine walk: 32 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-guardian-ward-home-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-guardian-ward-home-list-success-dark.png` | none |
| 1685 | Portal | flutter-guardian | ward-home | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1686 | Portal | flutter-guardian | ward-home | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1687 | Portal | flutter-guardian | ward-home | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1688 | Portal | flutter-guardian | ward-home | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1689 | Portal | flutter-guardian | ward-home | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1690 | Portal | flutter-guardian | ward-home | detail | success | GREEN | SPINE: opened guardian ward-home as the primary ward detail surface in both themes. Portal primary detail walk: 8 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-guardian-ward-home-detail-success-light.png`; `docs/audit/captures/2026-12-01/portal-guardian-ward-home-detail-success-dark.png` | none |
| 1691 | Portal | flutter-guardian | ward-home | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1692 | Portal | flutter-guardian | ward-home | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1693 | Portal | flutter-guardian | ward-home | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1694 | Portal | flutter-guardian | ward-home | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1695 | Portal | flutter-guardian | ward-home | create | error | RED | Not yet walked on this branch. | pending | none |
| 1696 | Portal | flutter-guardian | ward-home | create | success | N/A | N/A: guardians cannot create ward or tenant records; those are admin-provisioned records. | none | none |
| 1697 | Portal | flutter-guardian | ward-home | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1698 | Portal | flutter-guardian | ward-home | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1699 | Portal | flutter-guardian | ward-home | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1700 | Portal | flutter-guardian | ward-home | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1701 | Portal | flutter-guardian | ward-home | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1702 | Portal | flutter-guardian | ward-home | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1703 | Portal | flutter-guardian | ward-home | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1704 | Portal | flutter-guardian | ward-home | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1705 | Portal | flutter-guardian | ward-home | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1706 | Portal | flutter-guardian | ward-home | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1707 | Portal | flutter-guardian | ward-home | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1708 | Portal | flutter-guardian | ward-home | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1709 | Portal | flutter-guardian | ward-home | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1710 | Portal | flutter-guardian | ward-home | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1711 | Portal | flutter-guardian | ward-home | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1712 | Portal | flutter-guardian | ward-home | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1713 | Portal | flutter-guardian | ward-home | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1714 | Portal | flutter-guardian | ward-home | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1715 | Portal | flutter-guardian | ward-home | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1716 | Portal | flutter-guardian | ward-home | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1717 | Portal | flutter-guardian | ward-home | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1718 | Portal | flutter-guardian | ward-home | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1719 | Portal | flutter-guardian | ward-home | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1720 | Portal | flutter-guardian | ward-home | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1721 | Portal | flutter-guardian | ward-home | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1722 | Portal | flutter-guardian | ward-home | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1723 | Portal | flutter-guardian | ward-attendance | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1724 | Portal | flutter-guardian | ward-attendance | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1725 | Portal | flutter-guardian | ward-attendance | list | error | RED | Not yet walked on this branch. | pending | none |
| 1726 | Portal | flutter-guardian | ward-attendance | list | success | GREEN | SPINE: signed in through the Flutter Web portal, deep-linked to the real ward-attendance screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Guardian/visitor spine walk: 32 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-guardian-ward-attendance-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-guardian-ward-attendance-list-success-dark.png` | none |
| 1727 | Portal | flutter-guardian | ward-attendance | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1728 | Portal | flutter-guardian | ward-attendance | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1729 | Portal | flutter-guardian | ward-attendance | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1730 | Portal | flutter-guardian | ward-attendance | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1731 | Portal | flutter-guardian | ward-attendance | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1732 | Portal | flutter-guardian | ward-attendance | detail | success | N/A | N/A: ward attendance renders inline as history; the guardian portal has no attendance detail route or detail state. | none | none |
| 1733 | Portal | flutter-guardian | ward-attendance | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1734 | Portal | flutter-guardian | ward-attendance | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1735 | Portal | flutter-guardian | ward-attendance | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1736 | Portal | flutter-guardian | ward-attendance | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1737 | Portal | flutter-guardian | ward-attendance | create | error | RED | Not yet walked on this branch. | pending | none |
| 1738 | Portal | flutter-guardian | ward-attendance | create | success | N/A | N/A: guardians cannot create attendance records for a ward; attendance is tenant/front-desk owned. | none | none |
| 1739 | Portal | flutter-guardian | ward-attendance | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1740 | Portal | flutter-guardian | ward-attendance | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1741 | Portal | flutter-guardian | ward-attendance | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1742 | Portal | flutter-guardian | ward-attendance | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1743 | Portal | flutter-guardian | ward-attendance | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1744 | Portal | flutter-guardian | ward-attendance | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1745 | Portal | flutter-guardian | ward-attendance | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1746 | Portal | flutter-guardian | ward-attendance | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1747 | Portal | flutter-guardian | ward-attendance | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1748 | Portal | flutter-guardian | ward-attendance | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1749 | Portal | flutter-guardian | ward-attendance | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1750 | Portal | flutter-guardian | ward-attendance | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1751 | Portal | flutter-guardian | ward-attendance | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1752 | Portal | flutter-guardian | ward-attendance | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1753 | Portal | flutter-guardian | ward-attendance | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1754 | Portal | flutter-guardian | ward-attendance | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1755 | Portal | flutter-guardian | ward-attendance | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1756 | Portal | flutter-guardian | ward-attendance | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1757 | Portal | flutter-guardian | ward-attendance | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1758 | Portal | flutter-guardian | ward-attendance | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1759 | Portal | flutter-guardian | ward-attendance | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1760 | Portal | flutter-guardian | ward-attendance | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1761 | Portal | flutter-guardian | ward-attendance | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1762 | Portal | flutter-guardian | ward-attendance | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1763 | Portal | flutter-guardian | ward-attendance | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1764 | Portal | flutter-guardian | ward-attendance | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1765 | Portal | flutter-guardian | ward-leaves | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1766 | Portal | flutter-guardian | ward-leaves | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1767 | Portal | flutter-guardian | ward-leaves | list | error | RED | Not yet walked on this branch. | pending | none |
| 1768 | Portal | flutter-guardian | ward-leaves | list | success | GREEN | SPINE: signed in through the Flutter Web portal, deep-linked to the real ward-leaves screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Guardian/visitor spine walk: 32 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-guardian-ward-leaves-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-guardian-ward-leaves-list-success-dark.png` | none |
| 1769 | Portal | flutter-guardian | ward-leaves | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1770 | Portal | flutter-guardian | ward-leaves | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1771 | Portal | flutter-guardian | ward-leaves | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1772 | Portal | flutter-guardian | ward-leaves | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1773 | Portal | flutter-guardian | ward-leaves | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1774 | Portal | flutter-guardian | ward-leaves | detail | success | N/A | N/A: ward leave applications render inline as history; the guardian portal has no leave detail route or detail state. | none | none |
| 1775 | Portal | flutter-guardian | ward-leaves | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1776 | Portal | flutter-guardian | ward-leaves | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1777 | Portal | flutter-guardian | ward-leaves | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1778 | Portal | flutter-guardian | ward-leaves | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1779 | Portal | flutter-guardian | ward-leaves | create | error | RED | Not yet walked on this branch. | pending | none |
| 1780 | Portal | flutter-guardian | ward-leaves | create | success | N/A | N/A: guardians cannot create leave applications for a ward; leave applications are tenant-owned. | none | none |
| 1781 | Portal | flutter-guardian | ward-leaves | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1782 | Portal | flutter-guardian | ward-leaves | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1783 | Portal | flutter-guardian | ward-leaves | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1784 | Portal | flutter-guardian | ward-leaves | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1785 | Portal | flutter-guardian | ward-leaves | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1786 | Portal | flutter-guardian | ward-leaves | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1787 | Portal | flutter-guardian | ward-leaves | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1788 | Portal | flutter-guardian | ward-leaves | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1789 | Portal | flutter-guardian | ward-leaves | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1790 | Portal | flutter-guardian | ward-leaves | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1791 | Portal | flutter-guardian | ward-leaves | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1792 | Portal | flutter-guardian | ward-leaves | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1793 | Portal | flutter-guardian | ward-leaves | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1794 | Portal | flutter-guardian | ward-leaves | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1795 | Portal | flutter-guardian | ward-leaves | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1796 | Portal | flutter-guardian | ward-leaves | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1797 | Portal | flutter-guardian | ward-leaves | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1798 | Portal | flutter-guardian | ward-leaves | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1799 | Portal | flutter-guardian | ward-leaves | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1800 | Portal | flutter-guardian | ward-leaves | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1801 | Portal | flutter-guardian | ward-leaves | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1802 | Portal | flutter-guardian | ward-leaves | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1803 | Portal | flutter-guardian | ward-leaves | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1804 | Portal | flutter-guardian | ward-leaves | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1805 | Portal | flutter-guardian | ward-leaves | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1806 | Portal | flutter-guardian | ward-leaves | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1807 | Portal | flutter-guardian | notices | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1808 | Portal | flutter-guardian | notices | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1809 | Portal | flutter-guardian | notices | list | error | RED | Not yet walked on this branch. | pending | none |
| 1810 | Portal | flutter-guardian | notices | list | success | GREEN | SPINE: signed in through the Flutter Web portal, deep-linked to the real notices screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Guardian/visitor spine walk: 32 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-guardian-notices-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-guardian-notices-list-success-dark.png` | none |
| 1811 | Portal | flutter-guardian | notices | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1812 | Portal | flutter-guardian | notices | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1813 | Portal | flutter-guardian | notices | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1814 | Portal | flutter-guardian | notices | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1815 | Portal | flutter-guardian | notices | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1816 | Portal | flutter-guardian | notices | detail | success | GREEN | SPINE: walked guardian notice row to its detail dialog in both themes. Portal notice detail walk: 4 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-guardian-notice-detail-success-light.png`; `docs/audit/captures/2026-12-01/portal-guardian-notice-detail-success-dark.png` | none |
| 1817 | Portal | flutter-guardian | notices | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1818 | Portal | flutter-guardian | notices | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1819 | Portal | flutter-guardian | notices | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1820 | Portal | flutter-guardian | notices | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1821 | Portal | flutter-guardian | notices | create | error | RED | Not yet walked on this branch. | pending | none |
| 1822 | Portal | flutter-guardian | notices | create | success | N/A | N/A: guardians cannot create notices; notices are admin-published records. | none | none |
| 1823 | Portal | flutter-guardian | notices | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1824 | Portal | flutter-guardian | notices | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1825 | Portal | flutter-guardian | notices | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1826 | Portal | flutter-guardian | notices | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1827 | Portal | flutter-guardian | notices | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1828 | Portal | flutter-guardian | notices | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1829 | Portal | flutter-guardian | notices | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1830 | Portal | flutter-guardian | notices | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1831 | Portal | flutter-guardian | notices | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1832 | Portal | flutter-guardian | notices | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1833 | Portal | flutter-guardian | notices | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1834 | Portal | flutter-guardian | notices | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1835 | Portal | flutter-guardian | notices | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1836 | Portal | flutter-guardian | notices | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1837 | Portal | flutter-guardian | notices | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1838 | Portal | flutter-guardian | notices | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1839 | Portal | flutter-guardian | notices | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1840 | Portal | flutter-guardian | notices | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1841 | Portal | flutter-guardian | notices | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1842 | Portal | flutter-guardian | notices | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1843 | Portal | flutter-guardian | notices | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1844 | Portal | flutter-guardian | notices | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1845 | Portal | flutter-guardian | notices | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1846 | Portal | flutter-guardian | notices | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1847 | Portal | flutter-guardian | notices | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1848 | Portal | flutter-guardian | notices | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1849 | Portal | flutter-guardian | profile-privacy | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1850 | Portal | flutter-guardian | profile-privacy | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1851 | Portal | flutter-guardian | profile-privacy | list | error | RED | Not yet walked on this branch. | pending | none |
| 1852 | Portal | flutter-guardian | profile-privacy | list | success | GREEN | SPINE: signed in through the Flutter Web portal, deep-linked to the real profile-privacy screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Guardian/visitor spine walk: 32 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-guardian-profile-privacy-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-guardian-profile-privacy-list-success-dark.png` | none |
| 1853 | Portal | flutter-guardian | profile-privacy | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1854 | Portal | flutter-guardian | profile-privacy | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1855 | Portal | flutter-guardian | profile-privacy | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1856 | Portal | flutter-guardian | profile-privacy | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1857 | Portal | flutter-guardian | profile-privacy | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1858 | Portal | flutter-guardian | profile-privacy | detail | success | GREEN | SPINE: opened guardian profile-privacy as the primary guardian profile detail surface in both themes. Portal primary detail walk: 8 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-guardian-profile-privacy-detail-success-light.png`; `docs/audit/captures/2026-12-01/portal-guardian-profile-privacy-detail-success-dark.png` | none |
| 1859 | Portal | flutter-guardian | profile-privacy | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1860 | Portal | flutter-guardian | profile-privacy | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1861 | Portal | flutter-guardian | profile-privacy | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1862 | Portal | flutter-guardian | profile-privacy | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1863 | Portal | flutter-guardian | profile-privacy | create | error | RED | Not yet walked on this branch. | pending | none |
| 1864 | Portal | flutter-guardian | profile-privacy | create | success | N/A | N/A: a guardian profile is provisioned by admin; the guardian portal has no profile create flow. | none | none |
| 1865 | Portal | flutter-guardian | profile-privacy | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1866 | Portal | flutter-guardian | profile-privacy | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1867 | Portal | flutter-guardian | profile-privacy | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1868 | Portal | flutter-guardian | profile-privacy | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1869 | Portal | flutter-guardian | profile-privacy | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1870 | Portal | flutter-guardian | profile-privacy | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1871 | Portal | flutter-guardian | profile-privacy | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1872 | Portal | flutter-guardian | profile-privacy | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1873 | Portal | flutter-guardian | profile-privacy | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1874 | Portal | flutter-guardian | profile-privacy | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1875 | Portal | flutter-guardian | profile-privacy | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1876 | Portal | flutter-guardian | profile-privacy | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1877 | Portal | flutter-guardian | profile-privacy | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1878 | Portal | flutter-guardian | profile-privacy | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1879 | Portal | flutter-guardian | profile-privacy | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1880 | Portal | flutter-guardian | profile-privacy | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1881 | Portal | flutter-guardian | profile-privacy | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1882 | Portal | flutter-guardian | profile-privacy | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1883 | Portal | flutter-guardian | profile-privacy | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1884 | Portal | flutter-guardian | profile-privacy | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1885 | Portal | flutter-guardian | profile-privacy | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1886 | Portal | flutter-guardian | profile-privacy | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1887 | Portal | flutter-guardian | profile-privacy | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1888 | Portal | flutter-guardian | profile-privacy | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1889 | Portal | flutter-guardian | profile-privacy | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1890 | Portal | flutter-guardian | profile-privacy | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1891 | Portal | flutter-visitor-desk | visitor-home | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1892 | Portal | flutter-visitor-desk | visitor-home | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1893 | Portal | flutter-visitor-desk | visitor-home | list | error | RED | Not yet walked on this branch. | pending | none |
| 1894 | Portal | flutter-visitor-desk | visitor-home | list | success | GREEN | SPINE: signed in through the Flutter Web portal, deep-linked to the real visitor-home screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Guardian/visitor spine walk: 32 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-visitor-desk-visitor-home-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-visitor-desk-visitor-home-list-success-dark.png` | none |
| 1895 | Portal | flutter-visitor-desk | visitor-home | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1896 | Portal | flutter-visitor-desk | visitor-home | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1897 | Portal | flutter-visitor-desk | visitor-home | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1898 | Portal | flutter-visitor-desk | visitor-home | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1899 | Portal | flutter-visitor-desk | visitor-home | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1900 | Portal | flutter-visitor-desk | visitor-home | detail | success | GREEN | SPINE: walked visitor-home row into the visitor status detail surface in both themes. Visitor home detail walk: 2 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-visitor-home-detail-success-light.png`; `docs/audit/captures/2026-12-01/portal-visitor-home-detail-success-dark.png` | none |
| 1901 | Portal | flutter-visitor-desk | visitor-home | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1902 | Portal | flutter-visitor-desk | visitor-home | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1903 | Portal | flutter-visitor-desk | visitor-home | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1904 | Portal | flutter-visitor-desk | visitor-home | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1905 | Portal | flutter-visitor-desk | visitor-home | create | error | RED | Not yet walked on this branch. | pending | none |
| 1906 | Portal | flutter-visitor-desk | visitor-home | create | success | N/A | N/A: visitor home is the visitor list; visitor creation is owned by the visitor-register flow. | none | none |
| 1907 | Portal | flutter-visitor-desk | visitor-home | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1908 | Portal | flutter-visitor-desk | visitor-home | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1909 | Portal | flutter-visitor-desk | visitor-home | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1910 | Portal | flutter-visitor-desk | visitor-home | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1911 | Portal | flutter-visitor-desk | visitor-home | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1912 | Portal | flutter-visitor-desk | visitor-home | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1913 | Portal | flutter-visitor-desk | visitor-home | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1914 | Portal | flutter-visitor-desk | visitor-home | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1915 | Portal | flutter-visitor-desk | visitor-home | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1916 | Portal | flutter-visitor-desk | visitor-home | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1917 | Portal | flutter-visitor-desk | visitor-home | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1918 | Portal | flutter-visitor-desk | visitor-home | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1919 | Portal | flutter-visitor-desk | visitor-home | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1920 | Portal | flutter-visitor-desk | visitor-home | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1921 | Portal | flutter-visitor-desk | visitor-home | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1922 | Portal | flutter-visitor-desk | visitor-home | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1923 | Portal | flutter-visitor-desk | visitor-home | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1924 | Portal | flutter-visitor-desk | visitor-home | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1925 | Portal | flutter-visitor-desk | visitor-home | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1926 | Portal | flutter-visitor-desk | visitor-home | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1927 | Portal | flutter-visitor-desk | visitor-home | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1928 | Portal | flutter-visitor-desk | visitor-home | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1929 | Portal | flutter-visitor-desk | visitor-home | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1930 | Portal | flutter-visitor-desk | visitor-home | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1931 | Portal | flutter-visitor-desk | visitor-home | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1932 | Portal | flutter-visitor-desk | visitor-home | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1933 | Portal | flutter-visitor-desk | visitor-register | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1934 | Portal | flutter-visitor-desk | visitor-register | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1935 | Portal | flutter-visitor-desk | visitor-register | list | error | RED | Not yet walked on this branch. | pending | none |
| 1936 | Portal | flutter-visitor-desk | visitor-register | list | success | GREEN | SPINE: signed in through the Flutter Web portal, deep-linked to the real visitor-register screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Guardian/visitor spine walk: 32 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-visitor-desk-visitor-register-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-visitor-desk-visitor-register-list-success-dark.png` | none |
| 1937 | Portal | flutter-visitor-desk | visitor-register | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1938 | Portal | flutter-visitor-desk | visitor-register | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1939 | Portal | flutter-visitor-desk | visitor-register | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1940 | Portal | flutter-visitor-desk | visitor-register | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1941 | Portal | flutter-visitor-desk | visitor-register | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1942 | Portal | flutter-visitor-desk | visitor-register | detail | success | N/A | N/A: visitor-register is itself the create form; it has no detail route or detail state. | none | none |
| 1943 | Portal | flutter-visitor-desk | visitor-register | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1944 | Portal | flutter-visitor-desk | visitor-register | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1945 | Portal | flutter-visitor-desk | visitor-register | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1946 | Portal | flutter-visitor-desk | visitor-register | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1947 | Portal | flutter-visitor-desk | visitor-register | create | error | RED | Not yet walked on this branch. | pending | none |
| 1948 | Portal | flutter-visitor-desk | visitor-register | create | success | GREEN | SPINE: registered a real visitor through the Flutter Web visitor form and verified the new server record. Portal visitor happy walk: 3 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-visitor-register-create-filled-light.png`; `docs/audit/captures/2026-12-01/portal-visitor-register-create-success-light.png` | none |
| 1949 | Portal | flutter-visitor-desk | visitor-register | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1950 | Portal | flutter-visitor-desk | visitor-register | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1951 | Portal | flutter-visitor-desk | visitor-register | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1952 | Portal | flutter-visitor-desk | visitor-register | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1953 | Portal | flutter-visitor-desk | visitor-register | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1954 | Portal | flutter-visitor-desk | visitor-register | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1955 | Portal | flutter-visitor-desk | visitor-register | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1956 | Portal | flutter-visitor-desk | visitor-register | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1957 | Portal | flutter-visitor-desk | visitor-register | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 1958 | Portal | flutter-visitor-desk | visitor-register | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 1959 | Portal | flutter-visitor-desk | visitor-register | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 1960 | Portal | flutter-visitor-desk | visitor-register | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 1961 | Portal | flutter-visitor-desk | visitor-register | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 1962 | Portal | flutter-visitor-desk | visitor-register | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 1963 | Portal | flutter-visitor-desk | visitor-register | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 1964 | Portal | flutter-visitor-desk | visitor-register | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 1965 | Portal | flutter-visitor-desk | visitor-register | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 1966 | Portal | flutter-visitor-desk | visitor-register | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 1967 | Portal | flutter-visitor-desk | visitor-register | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 1968 | Portal | flutter-visitor-desk | visitor-register | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 1969 | Portal | flutter-visitor-desk | visitor-register | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 1970 | Portal | flutter-visitor-desk | visitor-register | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 1971 | Portal | flutter-visitor-desk | visitor-register | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 1972 | Portal | flutter-visitor-desk | visitor-register | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 1973 | Portal | flutter-visitor-desk | visitor-register | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 1974 | Portal | flutter-visitor-desk | visitor-register | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |
| 1975 | Portal | flutter-visitor-desk | visitor-status | list | empty | RED | Not yet walked on this branch. | pending | none |
| 1976 | Portal | flutter-visitor-desk | visitor-status | list | loading | RED | Not yet walked on this branch. | pending | none |
| 1977 | Portal | flutter-visitor-desk | visitor-status | list | error | RED | Not yet walked on this branch. | pending | none |
| 1978 | Portal | flutter-visitor-desk | visitor-status | list | success | GREEN | SPINE: signed in through the Flutter Web portal, deep-linked to the real visitor-status screen, verified the route stayed on that screen, and captured the server-rendered resident view in both themes. Guardian/visitor spine walk: 32 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-visitor-desk-visitor-status-list-success-light.png`; `docs/audit/captures/2026-12-01/portal-visitor-desk-visitor-status-list-success-dark.png` | none |
| 1979 | Portal | flutter-visitor-desk | visitor-status | list | partial | RED | Not yet walked on this branch. | pending | none |
| 1980 | Portal | flutter-visitor-desk | visitor-status | list | impossible | RED | Not yet walked on this branch. | pending | none |
| 1981 | Portal | flutter-visitor-desk | visitor-status | detail | empty | RED | Not yet walked on this branch. | pending | none |
| 1982 | Portal | flutter-visitor-desk | visitor-status | detail | loading | RED | Not yet walked on this branch. | pending | none |
| 1983 | Portal | flutter-visitor-desk | visitor-status | detail | error | RED | Not yet walked on this branch. | pending | none |
| 1984 | Portal | flutter-visitor-desk | visitor-status | detail | success | GREEN | SPINE: opened the server-created visitor status route and verified it stayed on that visitor status screen in both themes. Portal visitor happy walk: 3 passed, 0 failed; flutter test: 49 passed. | `docs/audit/captures/2026-12-01/portal-visitor-status-detail-success-light.png`; `docs/audit/captures/2026-12-01/portal-visitor-status-detail-success-dark.png` | none |
| 1985 | Portal | flutter-visitor-desk | visitor-status | detail | partial | RED | Not yet walked on this branch. | pending | none |
| 1986 | Portal | flutter-visitor-desk | visitor-status | detail | impossible | RED | Not yet walked on this branch. | pending | none |
| 1987 | Portal | flutter-visitor-desk | visitor-status | create | empty | RED | Not yet walked on this branch. | pending | none |
| 1988 | Portal | flutter-visitor-desk | visitor-status | create | loading | RED | Not yet walked on this branch. | pending | none |
| 1989 | Portal | flutter-visitor-desk | visitor-status | create | error | RED | Not yet walked on this branch. | pending | none |
| 1990 | Portal | flutter-visitor-desk | visitor-status | create | success | N/A | N/A: visitor-status is a read-only status surface; visitor creation is owned by the visitor-register flow. | none | none |
| 1991 | Portal | flutter-visitor-desk | visitor-status | create | partial | RED | Not yet walked on this branch. | pending | none |
| 1992 | Portal | flutter-visitor-desk | visitor-status | create | impossible | RED | Not yet walked on this branch. | pending | none |
| 1993 | Portal | flutter-visitor-desk | visitor-status | edit | empty | RED | Not yet walked on this branch. | pending | none |
| 1994 | Portal | flutter-visitor-desk | visitor-status | edit | loading | RED | Not yet walked on this branch. | pending | none |
| 1995 | Portal | flutter-visitor-desk | visitor-status | edit | error | RED | Not yet walked on this branch. | pending | none |
| 1996 | Portal | flutter-visitor-desk | visitor-status | edit | success | RED | Not yet walked on this branch. | pending | none |
| 1997 | Portal | flutter-visitor-desk | visitor-status | edit | partial | RED | Not yet walked on this branch. | pending | none |
| 1998 | Portal | flutter-visitor-desk | visitor-status | edit | impossible | RED | Not yet walked on this branch. | pending | none |
| 1999 | Portal | flutter-visitor-desk | visitor-status | cancel | empty | RED | Not yet walked on this branch. | pending | none |
| 2000 | Portal | flutter-visitor-desk | visitor-status | cancel | loading | RED | Not yet walked on this branch. | pending | none |
| 2001 | Portal | flutter-visitor-desk | visitor-status | cancel | error | RED | Not yet walked on this branch. | pending | none |
| 2002 | Portal | flutter-visitor-desk | visitor-status | cancel | success | RED | Not yet walked on this branch. | pending | none |
| 2003 | Portal | flutter-visitor-desk | visitor-status | cancel | partial | RED | Not yet walked on this branch. | pending | none |
| 2004 | Portal | flutter-visitor-desk | visitor-status | cancel | impossible | RED | Not yet walked on this branch. | pending | none |
| 2005 | Portal | flutter-visitor-desk | visitor-status | retire-delete | empty | RED | Not yet walked on this branch. | pending | none |
| 2006 | Portal | flutter-visitor-desk | visitor-status | retire-delete | loading | RED | Not yet walked on this branch. | pending | none |
| 2007 | Portal | flutter-visitor-desk | visitor-status | retire-delete | error | RED | Not yet walked on this branch. | pending | none |
| 2008 | Portal | flutter-visitor-desk | visitor-status | retire-delete | success | RED | Not yet walked on this branch. | pending | none |
| 2009 | Portal | flutter-visitor-desk | visitor-status | retire-delete | partial | RED | Not yet walked on this branch. | pending | none |
| 2010 | Portal | flutter-visitor-desk | visitor-status | retire-delete | impossible | RED | Not yet walked on this branch. | pending | none |
| 2011 | Portal | flutter-visitor-desk | visitor-status | cross-link | empty | RED | Not yet walked on this branch. | pending | none |
| 2012 | Portal | flutter-visitor-desk | visitor-status | cross-link | loading | RED | Not yet walked on this branch. | pending | none |
| 2013 | Portal | flutter-visitor-desk | visitor-status | cross-link | error | RED | Not yet walked on this branch. | pending | none |
| 2014 | Portal | flutter-visitor-desk | visitor-status | cross-link | success | RED | Not yet walked on this branch. | pending | none |
| 2015 | Portal | flutter-visitor-desk | visitor-status | cross-link | partial | RED | Not yet walked on this branch. | pending | none |
| 2016 | Portal | flutter-visitor-desk | visitor-status | cross-link | impossible | RED | Not yet walked on this branch. | pending | none |

## OPEN product decisions

- OPEN-001 (owner: Jay): a newly generated draft invoice opens a pending UPI payment expectation and shows a balance on the invoice detail, while the tenant dues endpoint still reports total dues as zero until the invoice is sent. Decide whether draft invoices should create obligations, count in dues, or stay inert until sent.
- OPEN-002 (owner: Jay): direct delete is offered for non-paid payment records, while the strictest money boundary would limit it to operator-clean-up rows or require void/invoice correction instead. Decide which non-paid payment states may be hard-deleted, and whether the success proof may delete a disposable local test record.
- OPEN-003 (owner: Jay): invoice rows without payment records can be hard-deleted, but the strictest money boundary may require cancellation/voiding instead even when no payment row exists. Decide whether any invoice may be hard-deleted, and whether the success proof may delete a disposable local test invoice.

## Automated proof counts

Latest focused Money admin proof at `fada4da` plus the current delete-walk worktree: Playwright chromium `12 passed` in `apps/web/e2e/form-card-layout.spec.ts`; real capture walk assertions `3 passed, 0 failed` for offline payment creation and `6 passed, 0 failed` for invoice creation plus the draft-to-send transition. Lint and typecheck are rerun before commit of each proof batch; exact exits are in the corresponding session logs.

## Grade line

Not run yet for this branch head.
