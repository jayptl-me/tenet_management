# Agent entry (Gemini)
## Where this agent runs decides what it may compute (OWNER.md rule 23b; Jay's pick 2026-11-05)

This block is in the repo on purpose: a clone carries no `~/.agents`, so a machine that is not Jay's Mac still reads
the rule. Test first, in one line: if `~/.agents/OWNER.md` exists, this is Jay's Mac; if it does not, it is not.

- On Jay's Mac: the no-compute law stands as written - no builds, test suites, linters, typechecks, formatters,
  installs, renders or background jobs there. Compute goes to a named compute box over ssh.
- Anywhere else - a cloud runner, CI, a container, any machine this repo was cloned onto: compute here. Install the
  toolchains and the project dependencies this project needs and run its own gates and suites. Do not hunt for Jay's
  ssh boxes; their absence is never a blocker and never a reason to report a gate blocked on them.
- Versions come from this project's own pins (`.tool-versions`, the lockfile and engine fields, the CI image, a Flutter
  or SDK version file), or the latest that config allows. Jay's personal LTS parity binds the Mac and his two named
  boxes only; a foreign machine does not chase it, and a project update on his machines happens when he asks for it.
- Proof from a non-Mac machine: a fully green local run may back a landing only when Jay's boxes are unreachable, and
  its receipt says `machine-attested`, names the gate list it ran and quotes each real exit line. A box receipt stays
  the preferred proof. A database, credential or service this machine does not have is reported NOT RUN with its
  reason - never skipped, never waived, never bought green.

`~/.agents/PROJECT-RULES.md` is the canonical text of this block and `~/.agents/MACHINES.md` names the three machine
classes; if a repo copy and PROJECT-RULES.md ever disagree, PROJECT-RULES.md is right and this copy gets corrected.


Full project instructions: **[AGENTS.md](./AGENTS.md)**

Load for multi-step work:

1. [docs/AGENT_CONTEXT.md](./docs/AGENT_CONTEXT.md) -- product split, paths, gates
2. [docs/PORTAL_CONNECTIVITY.md](./docs/PORTAL_CONNECTIVITY.md) -- CORS, auth, Flutter Web/iOS
3. [docs/audit/README.md](./docs/audit/README.md) -- open gaps

## Product split (do not violate)

- **Next.js `apps/web`:** admin only
- **Flutter `mobile/`:** tenant, guardian, visitor desk -- **Flutter Web + iOS + Android**
- **API `apps/api`:** shared HTTP backend

ASCII only. No emojis in agent output to the repo.
