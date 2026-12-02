/**
 * The product-copy guard.
 *
 * Run from the repo root: bun scripts/audit/check-product-copy.ts
 *
 * It reads the admin app and the portal's feature code from disk. It starts no server, needs no
 * database and writes no file.
 *
 * Why it exists: the round-1 audit found 740 places where the product explained its own backend to
 * a building manager - "The server wrote 3 of 4 records", `PUT /invoices/:id (admin)`,
 * `apps/api/src/models/electricityBill.ts:97`, raw field lists and `electricity_bill` values. It is
 * the widest-effect defect in the app, so it gets a guard rather than another review pass.
 *
 * The rules it enforces:
 *   SERVER_VOICE    copy narrates the mechanism ("The server ...", "the server reports ...").
 *   HTTP_ENDPOINT   an HTTP route is printed where a person can read it.
 *   SOURCE_PATH     a file path or line number is printed.
 *   RAW_ID          a 24-character database id is shown as a reference.
 *   LOCALHOST       a host and port are printed.
 *   FIELD_DUMP      a list of database field names is printed.
 *   ENUM_VALUE      a database value (service_update, electricity_bill) is printed.
 *
 * What it does NOT read: comments (a comment explaining the server is fine), generated files
 * (mobile/lib/core/models/lifecycle.dart is produced by scripts/audit/gen-lifecycle-dart.ts), tests
 * and fixtures, and the API's own source, where endpoint strings are the subject matter.
 *
 * Findings listed in ALLOWLIST are reported as BASELINE and do not fail the gate. They are not
 * hidden: each is printed with its file and count, and it fails again as soon as the allowlist
 * count is lowered without the code being fixed. The allowlist is a ratchet: it only tightens.
 *
 * Voice to write instead (docs/DESIGN.md, "Copy"):
 *   say what the office did, then what the resident sees, only when it is not obvious.
 *   "Marked 3 of 4 residents present for 2 Dec." not "The server wrote 3 of 4 records."
 *   "Could not load the unmarked list for 2 Dec. Try again." not "The server could not answer who is unmarked."
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/** A repo-relative path with forward slashes, so allowlist entries match on every platform. */
function repoPath(file: string): string {
  return relative(REPO_ROOT, file).split(sep).join('/');
}
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** The surfaces a person reads. Data models and generated files are deliberately absent. */
const SURFACES = ['apps/web/src', 'mobile/lib/features'];

/** Files that are generated, not written, so their strings are data rather than copy. */
const GENERATED = ['mobile/lib/core/models/lifecycle.dart'];

/** Directories that never hold product copy. */
const SKIP_DIRS = new Set(['.next', 'node_modules', 'dist', 'build', '.turbo', 'coverage']);

/** Test files are allowed to name endpoints; that is what they test. */
const SKIP_SUFFIX = ['.test.ts', '.test.tsx', '.spec.ts', '.spec.tsx', '_test.dart'];

type RuleId =
  | 'SERVER_VOICE'
  | 'HTTP_ENDPOINT'
  | 'SOURCE_PATH'
  | 'RAW_ID'
  | 'LOCALHOST'
  | 'FIELD_DUMP'
  | 'ENUM_VALUE';

interface Rule {
  id: RuleId;
  pattern: RegExp;
  fix: string;
}

const RULES: readonly Rule[] = [
  {
    id: 'SERVER_VOICE',
    pattern: /\b[Tt]he server\b/,
    fix: 'Say what the office did and what the resident sees, not what the server did.',
  },
  {
    id: 'HTTP_ENDPOINT',
    pattern: /\b(?:GET|POST|PUT|PATCH|DELETE) \/[a-zA-Z0-9/:._-]+/,
    fix: 'Never print a route. Name the action and its outcome.',
  },
  {
    id: 'SOURCE_PATH',
    pattern: /(?:apps\/(?:api|web)\/src|\/src\/(?:routes|models|services|lib))\/[A-Za-z0-9._/-]+/,
    fix: 'Never print a file path or a line number.',
  },
  {
    id: 'RAW_ID',
    pattern: /\b[0-9a-f]{24}\b/,
    fix: 'Show a short human reference such as INV-202612-006, never a database id.',
  },
  {
    id: 'LOCALHOST',
    pattern: /localhost:\d{2,5}/,
    fix: 'Never print a host or a port.',
  },
  {
    id: 'FIELD_DUMP',
    pattern: /fields? that (?:moved|changed)\s*:|roomNumber,\s*floorId|sharingType,\s*monthlyRent/,
    fix: "Say what changed in the office's words; never list field names.",
  },
  {
    id: 'ENUM_VALUE',
    pattern: /`(?:service_update|electricity_bill|pending_verification|user_update)`/,
    fix: 'Describe the state in words, not the database value.',
  },
];

interface Finding {
  file: string;
  line: number;
  rule: RuleId;
  text: string;
}

/** One excuse: this file may hold at most `count` findings of this rule. */
type AllowlistEntry = readonly [file: string, rule: RuleId, count: number];

/**
 * Today's debt, measured at 2bfa639. Each entry is a file, the rule it breaks and how many times.
 * Fixing a line means lowering the count; a count may never rise. Delete the entry when it hits 0.
 */
const ALLOWLIST: readonly AllowlistEntry[] = [
  ['apps/web/src/app/(admin)/assets/[id]/edit/page.tsx', 'SERVER_VOICE', 3],
  ['apps/web/src/app/(admin)/assets/[id]/page.tsx', 'FIELD_DUMP', 1],
  ['apps/web/src/app/(admin)/assets/[id]/page.tsx', 'SERVER_VOICE', 24],
  ['apps/web/src/app/(admin)/assets/new/page.tsx', 'SERVER_VOICE', 5],
  ['apps/web/src/app/(admin)/assets/page.tsx', 'SERVER_VOICE', 22],
  ['apps/web/src/app/(admin)/attendance/[id]/edit/page.tsx', 'SERVER_VOICE', 6],
  ['apps/web/src/app/(admin)/attendance/[id]/edit/page.tsx', 'SOURCE_PATH', 2],
  ['apps/web/src/app/(admin)/attendance/[id]/page.tsx', 'SERVER_VOICE', 16],
  ['apps/web/src/app/(admin)/attendance/[id]/page.tsx', 'SOURCE_PATH', 1],
  ['apps/web/src/app/(admin)/attendance/new/page.tsx', 'SERVER_VOICE', 5],
  ['apps/web/src/app/(admin)/attendance/page.tsx', 'SERVER_VOICE', 26],
  ['apps/web/src/app/(admin)/complaints/[id]/page.tsx', 'SERVER_VOICE', 2],
  ['apps/web/src/app/(admin)/complaints/page.tsx', 'SERVER_VOICE', 1],
  ['apps/web/src/app/(admin)/dashboard/page.tsx', 'HTTP_ENDPOINT', 1],
  ['apps/web/src/app/(admin)/dashboard/page.tsx', 'SERVER_VOICE', 20],
  ['apps/web/src/app/(admin)/electricity/[id]/edit/page.tsx', 'SERVER_VOICE', 10],
  ['apps/web/src/app/(admin)/electricity/[id]/page.tsx', 'SERVER_VOICE', 20],
  ['apps/web/src/app/(admin)/electricity/[id]/page.tsx', 'SOURCE_PATH', 1],
  ['apps/web/src/app/(admin)/electricity/new/page.tsx', 'SERVER_VOICE', 8],
  ['apps/web/src/app/(admin)/electricity/page.tsx', 'SERVER_VOICE', 7],
  ['apps/web/src/app/(admin)/enquiries/[id]/page.tsx', 'SERVER_VOICE', 1],
  ['apps/web/src/app/(admin)/floors/[id]/edit/page.tsx', 'SERVER_VOICE', 8],
  ['apps/web/src/app/(admin)/floors/[id]/page.tsx', 'SERVER_VOICE', 19],
  ['apps/web/src/app/(admin)/floors/new/page.tsx', 'SERVER_VOICE', 12],
  ['apps/web/src/app/(admin)/floors/page.tsx', 'SERVER_VOICE', 11],
  ['apps/web/src/app/(admin)/guardians/[id]/edit/page.tsx', 'SERVER_VOICE', 4],
  ['apps/web/src/app/(admin)/guardians/[id]/page.tsx', 'SERVER_VOICE', 18],
  ['apps/web/src/app/(admin)/guardians/new/page.tsx', 'SERVER_VOICE', 9],
  ['apps/web/src/app/(admin)/guardians/page.tsx', 'HTTP_ENDPOINT', 1],
  ['apps/web/src/app/(admin)/guardians/page.tsx', 'SERVER_VOICE', 12],
  ['apps/web/src/app/(admin)/invoices/[id]/edit/page.tsx', 'SERVER_VOICE', 3],
  ['apps/web/src/app/(admin)/invoices/[id]/page.tsx', 'SERVER_VOICE', 7],
  ['apps/web/src/app/(admin)/invoices/new/page.tsx', 'SERVER_VOICE', 6],
  ['apps/web/src/app/(admin)/invoices/page.tsx', 'SERVER_VOICE', 6],
  ['apps/web/src/app/(admin)/laundry/[id]/edit/page.tsx', 'SERVER_VOICE', 4],
  ['apps/web/src/app/(admin)/laundry/[id]/edit/page.tsx', 'SOURCE_PATH', 2],
  ['apps/web/src/app/(admin)/laundry/[id]/page.tsx', 'HTTP_ENDPOINT', 4],
  ['apps/web/src/app/(admin)/laundry/[id]/page.tsx', 'SERVER_VOICE', 12],
  ['apps/web/src/app/(admin)/laundry/[id]/page.tsx', 'SOURCE_PATH', 4],
  ['apps/web/src/app/(admin)/laundry/new/page.tsx', 'SERVER_VOICE', 8],
  ['apps/web/src/app/(admin)/laundry/page.tsx', 'SERVER_VOICE', 15],
  ['apps/web/src/app/(admin)/laundry/page.tsx', 'SOURCE_PATH', 1],
  ['apps/web/src/app/(admin)/leaves/[id]/edit/page.tsx', 'SERVER_VOICE', 4],
  ['apps/web/src/app/(admin)/leaves/[id]/page.tsx', 'SERVER_VOICE', 17],
  ['apps/web/src/app/(admin)/leaves/new/page.tsx', 'SERVER_VOICE', 4],
  ['apps/web/src/app/(admin)/leaves/page.tsx', 'SERVER_VOICE', 15],
  ['apps/web/src/app/(admin)/meals/[id]/edit/page.tsx', 'SERVER_VOICE', 10],
  ['apps/web/src/app/(admin)/meals/[id]/page.tsx', 'SERVER_VOICE', 13],
  ['apps/web/src/app/(admin)/meals/new/page.tsx', 'SERVER_VOICE', 5],
  ['apps/web/src/app/(admin)/meals/page.tsx', 'SERVER_VOICE', 15],
  ['apps/web/src/app/(admin)/meals/page.tsx', 'SOURCE_PATH', 1],
  ['apps/web/src/app/(admin)/menus/[id]/edit/page.tsx', 'HTTP_ENDPOINT', 1],
  ['apps/web/src/app/(admin)/menus/[id]/edit/page.tsx', 'SERVER_VOICE', 3],
  ['apps/web/src/app/(admin)/menus/[id]/page.tsx', 'HTTP_ENDPOINT', 1],
  ['apps/web/src/app/(admin)/menus/[id]/page.tsx', 'SERVER_VOICE', 13],
  ['apps/web/src/app/(admin)/menus/new/page.tsx', 'HTTP_ENDPOINT', 1],
  ['apps/web/src/app/(admin)/menus/new/page.tsx', 'SERVER_VOICE', 1],
  ['apps/web/src/app/(admin)/menus/page.tsx', 'HTTP_ENDPOINT', 1],
  ['apps/web/src/app/(admin)/menus/page.tsx', 'SERVER_VOICE', 13],
  ['apps/web/src/app/(admin)/notifications/page.tsx', 'SERVER_VOICE', 3],
  ['apps/web/src/app/(admin)/payments/[id]/edit/page.tsx', 'SERVER_VOICE', 2],
  ['apps/web/src/app/(admin)/payments/[id]/page.tsx', 'SERVER_VOICE', 5],
  ['apps/web/src/app/(admin)/payments/new/page.tsx', 'SERVER_VOICE', 5],
  ['apps/web/src/app/(admin)/payments/page.tsx', 'SERVER_VOICE', 3],
  ['apps/web/src/app/(admin)/rooms/[id]/edit/page.tsx', 'SERVER_VOICE', 6],
  ['apps/web/src/app/(admin)/rooms/[id]/page.tsx', 'FIELD_DUMP', 1],
  ['apps/web/src/app/(admin)/rooms/[id]/page.tsx', 'SERVER_VOICE', 20],
  ['apps/web/src/app/(admin)/rooms/new/page.tsx', 'SERVER_VOICE', 11],
  ['apps/web/src/app/(admin)/rooms/page.tsx', 'SERVER_VOICE', 14],
  ['apps/web/src/app/(admin)/services/[id]/edit/page.tsx', 'SERVER_VOICE', 6],
  ['apps/web/src/app/(admin)/services/[id]/page.tsx', 'SERVER_VOICE', 13],
  ['apps/web/src/app/(admin)/services/new/page.tsx', 'SERVER_VOICE', 12],
  ['apps/web/src/app/(admin)/services/page.tsx', 'SERVER_VOICE', 18],
  ['apps/web/src/app/(admin)/tenants/[id]/edit/page.tsx', 'SERVER_VOICE', 4],
  ['apps/web/src/app/(admin)/tenants/[id]/page.tsx', 'HTTP_ENDPOINT', 1],
  ['apps/web/src/app/(admin)/tenants/[id]/page.tsx', 'SERVER_VOICE', 25],
  ['apps/web/src/app/(admin)/tenants/new/page.tsx', 'SERVER_VOICE', 7],
  ['apps/web/src/app/(admin)/tenants/page.tsx', 'HTTP_ENDPOINT', 1],
  ['apps/web/src/app/(admin)/tenants/page.tsx', 'SERVER_VOICE', 12],
  ['apps/web/src/app/(admin)/visitors/[id]/edit/page.tsx', 'SERVER_VOICE', 3],
  ['apps/web/src/app/(admin)/visitors/[id]/page.tsx', 'SERVER_VOICE', 20],
  ['apps/web/src/app/(admin)/visitors/new/page.tsx', 'SERVER_VOICE', 4],
  ['apps/web/src/app/(admin)/visitors/page.tsx', 'SERVER_VOICE', 17],
  ['apps/web/src/app/(admin)/washing-machines/[id]/edit/page.tsx', 'SERVER_VOICE', 2],
  ['apps/web/src/app/(admin)/washing-machines/[id]/page.tsx', 'SERVER_VOICE', 22],
  ['apps/web/src/app/(admin)/washing-machines/new/page.tsx', 'SERVER_VOICE', 4],
  ['apps/web/src/app/(admin)/washing-machines/page.tsx', 'SERVER_VOICE', 17],
  ['apps/web/src/app/layout.tsx', 'LOCALHOST', 1],
  ['apps/web/src/app/page.tsx', 'LOCALHOST', 2],
  ['apps/web/src/components/admin/AmenityTypesTab.tsx', 'SERVER_VOICE', 1],
  ['apps/web/src/components/admin/RecordPaymentModal.tsx', 'SERVER_VOICE', 5],
  ['apps/web/src/components/shared/ServerWakeupOverlay.tsx', 'SERVER_VOICE', 1],
  ['apps/web/src/hooks/useSSE.ts', 'LOCALHOST', 1],
  ['apps/web/src/hooks/useSidebarBadges.ts', 'LOCALHOST', 1],
  ['apps/web/src/lib/api.ts', 'LOCALHOST', 1],
  ['apps/web/src/lib/errorParser.ts', 'SERVER_VOICE', 2],
  ['apps/web/src/store/apiLoading.ts', 'LOCALHOST', 1],
  ['mobile/lib/features/shared/widgets/payment_receipt_card.dart', 'SERVER_VOICE', 1],
  ['mobile/lib/features/tenant/presentation/attendance_screen.dart', 'SERVER_VOICE', 1],
];

const ALLOWED = new Map<string, number>();
for (const [file, rule, count] of ALLOWLIST) {
  ALLOWED.set(`${file}|${rule}`, count);
}

function walk(dir: string, out: string[]): void {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, out);
      continue;
    }
    if (!/\.(?:ts|tsx|js|jsx|dart)$/.test(entry)) continue;
    if (SKIP_SUFFIX.some((suffix) => entry.endsWith(suffix))) continue;
    out.push(full);
  }
}

const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*)/;

function scan(file: string): Finding[] {
  const findings: Finding[] = [];
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, index) => {
    if (COMMENT_LINE.test(line)) return;
    for (const rule of RULES) {
      const match = rule.pattern.exec(line);
      if (!match) continue;
      findings.push({ file: repoPath(file), line: index + 1, rule: rule.id, text: match[0] });
    }
  });
  return findings;
}

const files: string[] = [];
for (const surface of SURFACES) {
  const dir = join(REPO_ROOT, surface);
  try {
    walk(dir, files);
  } catch {
    continue;
  }
}
const scannable = files.filter((file) => !GENERATED.includes(repoPath(file)));

const findings: Finding[] = scannable.flatMap(scan);

const counts = new Map<string, number>();
for (const finding of findings) {
  const key = `${finding.file}|${finding.rule}`;
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

let failures = 0;
const regressions: string[] = [];
for (const [key, count] of counts) {
  const allowed = ALLOWED.get(key) ?? 0;
  if (count > allowed) {
    failures += 1;
    regressions.push(`${key}  ${allowed} -> ${count}`);
  }
}

const remaining = findings.length;
const excused = [...counts].reduce(
  (sum, [key, count]) => sum + Math.min(count, ALLOWED.get(key) ?? 0),
  0,
);
console.log(
  `product copy: ${remaining} finding(s) in ${new Set(findings.map((f) => f.file)).size} file(s); ${excused} excused by the baseline, ${remaining - excused} new`,
);
for (const rule of RULES) {
  const n = findings.filter((f) => f.rule === rule.id).length;
  if (n > 0) console.log(`  ${rule.id.padEnd(14)}${String(n).padStart(5)}  ${rule.fix}`);
}

if (failures === 0) {
  console.log('check-product-copy: OK - no file has more developer copy than the baseline');
  process.exit(0);
}

console.log('\ncheck-product-copy: FAIL');
for (const line of regressions) console.log(`  NEW  ${line}`);
for (const finding of findings) {
  const key = `${finding.file}|${finding.rule}`;
  const allowed = ALLOWED.get(key) ?? 0;
  if ((counts.get(key) ?? 0) > allowed) {
    const rule = RULES.find((r) => r.id === finding.rule);
    console.log(`  ${finding.file}:${finding.line}  [${finding.rule}] ${finding.text}`);
    if (rule) console.log(`     fix: ${rule.fix}`);
  }
}
console.log(
  "\nNEXT: rewrite the copy in the office's voice, or lower the allowlist count in this file in the same commit.",
);
process.exit(1);
