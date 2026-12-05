# Fresh-clone grade receipt

SHA: `ba1af2b208c064f90fbdbeca1ce1c4c35a9eea3c` (`git ls-remote origin refs/heads/unit/landed-defect-fixes` before this receipt commit)

Scope: this receipt covers the primary-button pair, the brand text rung, the laundry one-booking empty-state gate, and the resident-safe server-message allowlist. It does **not** claim that all contrast is fixed. The semantic status-colour ladders remain a separate next unit; light-mode warning/danger/success/info failures measured by Jay are not fixed here.

Clone: `/home/ubuntu/repos/tenet-grade-ba1af2b`; fresh sparse clone checked out at the exact pushed SHA; no `apps/api/.env`; `git status --short` printed 0 lines after the counted run. The clone used `git clone --reference-if-able /home/ubuntu/repos/tenet-management/.git`; `.git/objects/info/alternates` points at `/home/ubuntu/repos/tenet-management/.git/objects`, sharing immutable Git objects only. Sparse checkout included `apps`, `mobile`, `packages` and `scripts`, omitted `docs`, then materialized exactly `docs/THEMING_ARCHITECTURE.md` and the two archived theme PNGs required by tests with `git show HEAD:<path>`.

Command: `bash scripts/grade.sh`

Disk before cloning/grading:

```text
/dev/root       124G  123G  891M 100% /
```

Disk after the counted green run:

```text
/dev/root       124G  124G  865M 100% /
```

Disk-pressure handling: the first unreferenced clone attempt could not use the intended object alternate because the source was a linked checkout; it was moved intact, not deleted, to `/dev/shm/tenet-temp-preservation/disk-pressure-2026-12-04/tenet-grade-ba1af2b-unreferenced-clone` (710M) after `/dev/shm` was remounted at 20G. Current-checkout regenerable outputs were moved intact, not deleted, to `/dev/shm/tenet-temp-preservation/disk-pressure-2026-12-04/laundry-authority-current-regenerable-outputs/`: `dart-tool`, `next-dev`, and `flutter-build`. Undo lines:

```bash
mv /dev/shm/tenet-temp-preservation/disk-pressure-2026-12-04/laundry-authority-current-regenerable-outputs/dart-tool /home/ubuntu/repos/tenet-laundry-authority/mobile/.dart_tool
mv /dev/shm/tenet-temp-preservation/disk-pressure-2026-12-04/laundry-authority-current-regenerable-outputs/next-dev /home/ubuntu/repos/tenet-laundry-authority/apps/web/.next
mv /dev/shm/tenet-temp-preservation/disk-pressure-2026-12-04/laundry-authority-current-regenerable-outputs/flutter-build /home/ubuntu/repos/tenet-laundry-authority/mobile/build
```

The first exact-grade attempt red-stopped at `API_TEST:1` only because MongoDB printed `available disk space of 469168128 bytes is less than required minimum of 524288000`. That is a capacity failure, not a code failure. The counted run is the rerun in `/tmp/ba1-grade2.out`; no test was retried after a product red.

Full gate lines from the counted run:

```text
INSTALL:0
API_TYPECHECK:0
API_LINT:0
API_FORMAT:0
API_TEST:0
FONT_LICENCES:0
WEB_TYPECHECK:0
WEB_LINT:0
WEB_FORMAT:0
WEB_TEST:0
WEB_BUILD:0
FLUTTER_PUB:0
FLUTTER_ANALYZE:0
FLUTTER_TEST:0
```

Counts from the counted run, verbatim where the runner prints them:

```text
API: Test Files  37 passed (37)
API: Tests  237 passed (237)
Web: 67 pass, 0 fail
Flutter: 117 tests; All tests passed! (`+116` is the final zero-based test counter line)
```

Primary-button pair table measured from the CSS:

| theme      | mode  | on-brand | brand-500 | fill ratio | hover fill | hover ratio |
| ---------- | ----- | -------- | --------: | ---------: | ---------: | ----------: |
| brutalist  | light | #000000  |   #f59e0b |     9.78:1 |    #fbbf24 |     12.58:1 |
| brutalist  | dark  | #000000  |   #f59e0b |     9.78:1 |    #fbbf24 |     12.58:1 |
| custom     | light | #000000  |   #14b8a6 |     8.44:1 |    #2dd4bf |     11.28:1 |
| custom     | dark  | #000000  |   #14b8a6 |     8.44:1 |    #2dd4bf |     11.28:1 |
| neumorphic | light | #000000  |   #5c6bff |     5.00:1 |    #9ba2ff |      9.01:1 |
| neumorphic | dark  | #1e1f28  |   #7c8aff |     5.41:1 |    #9ba2ff |      7.03:1 |
| saas       | light | #ffffff  |   #5452ea |     5.57:1 |    #4f46e5 |      6.29:1 |
| saas       | dark  | #ffffff  |   #5452ea |     5.57:1 |    #4f46e5 |      6.29:1 |
| soft-ui    | light | #000000  |   #06b6d4 |     8.65:1 |    #67e8f9 |     14.49:1 |
| soft-ui    | dark  | #000000  |   #22d3ee |    11.62:1 |    #67e8f9 |     14.49:1 |

Brand text-rung table measured from the CSS:

| theme      | mode  | brand-600 text | page background | text ratio |
| ---------- | ----- | -------------: | --------------: | ---------: |
| brutalist  | light |        #b45309 |         #fafaf9 |     4.81:1 |
| brutalist  | dark  |        #fbbf24 |         #0c0a09 |    11.83:1 |
| custom     | light |        #0f766e |         #fafafa |     5.24:1 |
| custom     | dark  |        #2dd4bf |         #09090b |    10.69:1 |
| neumorphic | light |        #4956cc |         #edf0f2 |     5.26:1 |
| neumorphic | dark  |        #9ba2ff |         #0f1018 |     8.13:1 |
| saas       | light |        #4f46e5 |         #f8f8fa |     5.93:1 |
| saas       | dark  |        #818cf8 |         #09090b |     6.67:1 |
| soft-ui    | light |        #0e7490 |         #f8fafc |     5.12:1 |
| soft-ui    | dark  |        #67e8f9 |         #020617 |    13.92:1 |

Guard and negative-control exit lines:

```text
source control: SOURCE_CONTROL_EXIT:1; offender `app/reset-password/page.tsx`; `5 pass`, `1 fail`
dark text-rung control: DARK_TEXT_CONTROL_EXIT:1; row `saas.css dark: #4f46e5 on #09090b = 3.16`; `5 pass`, `1 fail`
restore: RESTORE_EXIT:0; `6 pass`, `0 fail`, `15 expect() calls`
equal ink/fill control: primary-pair test red; `3 pass`, `2 fail`
nearest wrong value control: `saas.css light primary: #ffffff on #6366f1 = 4.47`; `4 pass`, `1 fail`
FEATURE_DISABLED allowlist control: test red, actual message began `Feature "m ...`; restoring the allowlist returned green
laundry red first: one-booking test red with `No laundry slots` present before the gate fix; after `_slots.isEmpty`, focused laundry widget file printed `00:01 +9: All tests passed!`
```

API error-code sweep: `git grep -n "code: '" apps/api/src` enumerated 77 distinct code literals. The resident-safe allowlist intentionally contains exactly three: `INVALID_INPUT`, `SLOT_DATE_UNREADABLE`, and `VALIDATION_ERROR`. Every other code, including `FEATURE_DISABLED`, and every message without one of those codes falls back to portal copy.

Capture evidence: `docs/audit/captures/2026-12-04-brand-pair-a8e94129/` contains eight 1440x1000 captures with `BUILD.txt` naming source sha `a8e941294052ed739e7bbde054be2d0039cbb53d`. Product files are unchanged between that capture sha and graded `ba1af2b208c064f90fbdbeca1ce1c4c35a9eea3c`; `git diff --name-only a8e941294052ed739e7bbde054be2d0039cbb53d ba1af2b208c064f90fbdbeca1ce1c4c35a9eea3c -- apps/web/src mobile/lib apps/api/src packages` printed 0 lines. Correction: the files named `clay` in that batch are actually the existing cool-blue `neumorphic` preset. They are mislabelled evidence for the pair fix, not real clay evidence; they remain in place. Real warm clay is the next unit.

Machine-independence control: `grep -n "\.env" scripts/grade.sh` exits 1 with no output.

Verdict: GREEN for the full fresh-clone gate on `ba1af2b208c064f90fbdbeca1ce1c4c35a9eea3c` (`git ls-remote origin refs/heads/unit/landed-defect-fixes` before this receipt commit), subject to the object-sharing and sparse-checkout disclosure above. This receipt commit is documentation-only evidence after the graded SHA.
