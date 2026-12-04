# Tenet portal design contract

Every theme ships in light and dark; the user chooses the theme. Soft Clay is the default. The preference is account-wide with a local fallback. Every theme keeps contrast at least 4.5:1.

| Theme          | Light tokens: bg, card, text, muted, accent, on-accent, border | Dark tokens: bg, card, text, muted, accent, on-accent, border | Radius/status                       |
| -------------- | -------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------- |
| Soft Clay      | #F3EDE6, #FFFBF6, #2B2521, #6B6259, #B4553A, #FFFFFF, #E7DDD3  | #221D19, #2C2621, #F1E9E1, #B3A79C, #D97757, #1A1512, #3A332C | 14; default; pill tabs; soft shadow |
| Calm Teal      | #F6FAF9, #FFFFFF, #0F1F1C, #5F726E, #0F766E, #FFFFFF, #DCE7E4  | #0E1716, #14201E, #E6F0EE, #9FB3AF, #2DD4BF, #06201C, #22302D | 10; pill tabs; hairline             |
| Warm Editorial | #FAF7F2, #FFFDF9, #1C1917, #6B6259, #8C3B2E, #FFFFFF, #E5DED4  | #171412, #201C19, #F2EDE6, #B5A99C, #C06A5B, #1A1210, #322B26 | 2; serif headings; rule lines       |
| Soft Neumorph  | #EEF1F7, #EEF1F7, #2A2F45, #5F6680, #4F5BE8, #FFFFFF, #E2E6F0  | #12141C, #1A1D28, #E6E9F5, #9AA2BF, #7C8AFF, #0E1020, #232838 | 20; pressed soft shadow             |
| Sage & Sand    | #F2F4EC, #FBFCF7, #243024, #5F6D59, #5F7A52, #FFFFFF, #DDE3D3  | #161A14, #1E231A, #E8EDE2, #A3B096, #8FA97E, #10160E, #2C3526 | 16; pill tabs                       |
| Bold Amber     | #FFFDF6, #FFFFFF, #111111, #555555, #D97706, #111111, #111111  | #111111, #1A1A1A, #F5F5F5, #A0A0A0, #F59E0B, #111111, #F5F5F5 | 4; 2px border; uppercase labels     |

2026-12-04 correction: Soft Clay muted, Soft Neumorph muted, Soft Neumorph accent and Sage & Sand muted now match the shipped phone tokens because the earlier table values failed the 4.5:1 rule stated above.

## Laundry machines

Product: residents claim and track shared laundry machines. Character: calm, domestic, exact. World: a utility room of enamel, timers, numbered machines and a small queue. Moment: the machine itself, drawn as our own vector object with a state ring and a live countdown when the server provides one. Signature: a mono `free at` / `yours until` line. Pattern: machine object with a live timer, designed safe.

Machine truth comes only from the model: `status`, `currentUserId`, `claimedAt`, `timerDuration` and `timerEndsAt`. When `timerEndsAt` is null, the interface shows the state only and never invents a countdown. One accent is used once for the real claim action; status is a small dot plus words, never a saturated pill stack or full-width colour bar.

Status: six-theme contract and settings picker shipped; laundry-machine direction commissioned for the tenant portal.
