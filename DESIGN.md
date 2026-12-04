# DESIGN.md — Tenet

The project's design contract. Where this file and a general taste rule disagree, this file wins
inside this project. Written 2026-12-02 from Jay's picks.

## The standing rule: every theme ships, the user chooses

The product never imposes one look. Every theme is built, kept, and offered. The resident picks in
Settings; the choice follows them to any device. The admin panel follows the same rule with its own
theme list.

This is not a roadmap item. A theme that exists must be selectable; a theme that is not selectable
does not exist.

## The six themes

Each theme ships light and dark, and both are first-class.

| Theme | Accent | Surface | Character |
| --- | --- | --- | --- |
| **Soft Clay** (default) | terracotta `#B4553A` / dark `#D97757` | warm clay `#F3EDE6` / `#221D19` | Jay's signature: calm, handmade, soft card lift, pill tabs |
| **Calm Teal** | teal `#0F766E` / `#2DD4BF` | cool wash `#F6FAF9` / `#0E1716` | the restrained current accent, white cards, hairlines |
| **Warm Editorial** | brick `#8C3B2E` / `#C06A5B` | paper `#FAF7F2` / `#171412` | serif headings, mono times, thin rules, no shadow |
| **Soft Neumorph** | indigo `#5C6BFF` / `#7C8AFF` | blue-grey `#EEF1F7` / `#12141C` | pressed soft surfaces, larger radii |
| **Sage & Sand** | sage `#5F7A52` / `#8FA97E` | warm sand `#F2F4EC` / `#161A14` | muted, natural, generous radii |
| **Bold Amber** | amber `#D97706` / `#F59E0B` | paper white `#FFFDF6` / `#111111` | near-black 2px rules, stamped uppercase labels |

Reference renders of all six on the Meals screen, light and dark:
`YardA/yarda/projects/tenet-pg-management/lane/design/tenant-portal-options-light.html` and
`...-dark.html`.

## Behaviour

- **Default:** Soft Clay on first open.
- **Persistence:** account-wide. One small API field (a user preference), with a local fallback so a
  theme still applies offline. A change applies live, no restart.
- **Picker:** in Settings, every theme shown as a live mini-preview in the theme's own colours, light
  and dark. One tap applies and saves.
- **No hidden themes:** a theme in the code but not in the picker is a defect.

## Non-negotiables (apply to every theme)

- Contrast at least 4.5:1 for text; a theme that fails is fixed, never shipped broken.
- 8pt spacing grid, hairline borders, small radii; pill shapes only for calls to action.
- Custom components only; no native browser or platform chrome where we can draw our own.
- One accent per theme; one visual standout per screen (the primary action).
- Numbers in mono. Light and dark always ship together.
- Motion serves the product: 100-300 ms for transitions, a single restrained spring, and a static
  fallback under reduced motion.
- Accessibility on every screen: focus visible, labels announced, targets sized for a thumb.

## Where it is built

The resident portal is Flutter (`mobile/`). Themes are implemented as a `ThemeExtension` token set,
one `ThemeData` per theme per brightness, selected by a theme controller that reads the account
preference. Never hardcode a colour in a screen; read the token.

## Status

Design contract written. Implementation not started (2026-12-02). The build unit: theme tokens,
six themes light and dark, the Settings picker with live preview, the account-wide preference, and a
capture pair per theme per key screen as proof.