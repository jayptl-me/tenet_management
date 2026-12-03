# Tenant surface specification

The tenant surface is the Flutter portal served for residents. It is the only resident-facing application surface; the Next.js application is the office surface and must not grow tenant routes.

## Resident shell

The signed-in resident shell has Home, Meals, Services, Payments and More. Home is the resident's day: dues, recent notices, meals and service state. Payments is the money ledger: dues, invoices, payments and the payment detail the resident can read. More carries the lower-frequency records: complaints, attendance, leave, visitors, laundry, notifications, profile and settings.

## Truth rules

- Money copy comes from server state. The portal never derives a final payable, paid or overdue truth on the client.
- A resident sees only their own room, invoices, payments, complaints, leaves, laundry slots and notifications.
- A draft office invoice is never shown as issued to a resident. A resident-visible invoice is sent or a later money state.
- Dates and money are written for a person, not as raw ISO strings, database ids or API codes.
- Empty, loading, error and permission-denied states are designed states, not blank screens or framework exceptions.

## Capture contract

Every tenant capture batch names the exact product sha in `BUILD.txt`, records the rendered route names in `screens:`, and stores light and dark images for each screen. State captures use the suffixes `state-empty`, `state-loading`, `state-error` and `state-denied`.
