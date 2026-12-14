/**
 * Onboarding documentation and environment template parity audit.
 *
 * Ensures:
 *   1. Root README.md exists and links to docs/README.md.
 *   2. Active onboarding docs contain zero broken relative links, zero references
 *      to deleted/gitignored paths (AGENTS.md, .sixthrules, .claude, CREDENTIALS.md),
 *      and ASCII-only text.
 *   3. apps/api/.env.example documents every key defined in apps/api/src/lib/env.ts.
 *   4. apps/web/.gitignore allows !.env.example and apps/web/.env.example documents
 *      every non-standard process.env.* key read in apps/web.
 *   5. docs/AGENT_CONTEXT.md documents every root script in package.json.
 *
 * Run from the repo root: bun scripts/audit/check-onboarding.ts
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));

export const ACTIVE_ONBOARDING_DOCS = [
  'README.md',
  'docs/README.md',
  'docs/AGENT_CONTEXT.md',
  'docs/PORTAL_CONNECTIVITY.md',
  'docs/specs/README.md',
  'docs/audit/AGENT_PLAYBOOK.md',
  'mobile/README.md',
] as const;

const FORBIDDEN_DOC_PATTERNS: readonly { label: string; pattern: RegExp }[] = [
  { label: 'AGENTS.md', pattern: /\bAGENTS\.md\b/ },
  { label: '.sixthrules', pattern: /\.sixthrules\b/ },
  { label: '.claude', pattern: /\.claude\b/ },
  { label: 'CREDENTIALS.md', pattern: /\bCREDENTIALS\.md\b/ },
];

const STANDARD_RUNTIME_ENV_KEYS = new Set(['NODE_ENV', 'CI', 'TZ']);

export interface OnboardingFinding {
  check: 'docs' | 'api-env' | 'web-env' | 'scripts';
  file: string;
  message: string;
}

export interface OnboardingAuditInput {
  repoRoot: string;
  docs: Record<string, string>;
  apiEnvSchemaSource: string;
  apiEnvExampleContent: string;
  webGitignoreContent: string;
  webEnvExampleContent: string;
  webEnvKeysInCode: readonly string[];
  rootPackageScripts: readonly string[];
  pathExists?: (absPath: string) => boolean;
}

export function extractApiEnvSchemaKeys(envSource: string): string[] {
  const schemaMatch = envSource.match(/z\.object\(\{([\s\S]*?)\n\}\);/);
  if (!schemaMatch?.[1]) return [];
  const keys: string[] = [];
  for (const match of schemaMatch[1].matchAll(/^\s{2}([A-Z][A-Z0-9_]+)\s*:/gm)) {
    if (match[1]) keys.push(match[1]);
  }
  return keys;
}

export function extractEnvTemplateKeys(templateContent: string): Set<string> {
  const keys = new Set<string>();
  for (const match of templateContent.matchAll(/^(?:#\s*)?([A-Z][A-Z0-9_]+)\s*=/gm)) {
    if (match[1]) keys.add(match[1]);
  }
  return keys;
}

function walkTsFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      walkTsFiles(fullPath, out);
    } else if (/\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(entry)) {
      out.push(fullPath);
    }
  }
  return out;
}

export function collectWebEnvKeysFromDisk(repoRoot: string): string[] {
  const files = walkTsFiles(join(repoRoot, 'apps/web/src'));
  const playwrightConfig = join(repoRoot, 'apps/web/playwright.config.ts');
  if (existsSync(playwrightConfig)) files.push(playwrightConfig);

  const keys = new Set<string>();
  for (const file of files) {
    const content = readFileSync(file, 'utf8');
    for (const match of content.matchAll(/process\.env\.([A-Z][A-Z0-9_]+)/g)) {
      const key = match[1];
      if (key && !STANDARD_RUNTIME_ENV_KEYS.has(key)) {
        keys.add(key);
      }
    }
  }
  return [...keys].sort();
}

export function checkOnboarding(input: OnboardingAuditInput): OnboardingFinding[] {
  const findings: OnboardingFinding[] = [];
  const checkPath = input.pathExists ?? existsSync;

  // 1. Active onboarding docs: existence, links, forbidden dead paths, ASCII-only.
  const rootReadme = input.docs['README.md'];
  if (!rootReadme || rootReadme.trim().length === 0) {
    findings.push({
      check: 'docs',
      file: 'README.md',
      message: 'root README.md is missing or empty',
    });
  } else if (!rootReadme.includes('docs/README.md')) {
    findings.push({
      check: 'docs',
      file: 'README.md',
      message: 'root README.md must link to docs/README.md',
    });
  }

  for (const docPath of ACTIVE_ONBOARDING_DOCS) {
    const content = input.docs[docPath];
    if (content === undefined) {
      findings.push({
        check: 'docs',
        file: docPath,
        message: 'active onboarding document is missing',
      });
      continue;
    }

    const lines = content.split('\n');
    for (let idx = 0; idx < lines.length; idx += 1) {
      const line = lines[idx] ?? '';
      const lineNum = idx + 1;

      if (/[^\x00-\x7F]/.test(line)) {
        findings.push({
          check: 'docs',
          file: `${docPath}:${lineNum}`,
          message: 'non-ASCII character found; documentation must be ASCII only',
        });
      }

      for (const forbidden of FORBIDDEN_DOC_PATTERNS) {
        if (forbidden.pattern.test(line)) {
          findings.push({
            check: 'docs',
            file: `${docPath}:${lineNum}`,
            message: `references deleted or gitignored path "${forbidden.label}"`,
          });
        }
      }

      for (const match of line.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)) {
        const rawTarget = match[2]?.trim() ?? '';
        if (!rawTarget || /^(?:https?:|mailto:|#)/.test(rawTarget)) continue;
        const cleanTarget = rawTarget.split('#')[0]?.split('?')[0] ?? '';
        if (!cleanTarget) continue;
        const resolved = resolve(input.repoRoot, dirname(docPath), cleanTarget);
        if (!checkPath(resolved)) {
          findings.push({
            check: 'docs',
            file: `${docPath}:${lineNum}`,
            message: `broken relative link "${rawTarget}"`,
          });
        }
      }
    }
  }

  // 2. API env template parity (apps/api/src/lib/env.ts vs apps/api/.env.example).
  const apiSchemaKeys = extractApiEnvSchemaKeys(input.apiEnvSchemaSource);
  const apiTemplateKeys = extractEnvTemplateKeys(input.apiEnvExampleContent);
  if (apiSchemaKeys.length === 0) {
    findings.push({
      check: 'api-env',
      file: 'apps/api/src/lib/env.ts',
      message: 'could not parse any environment keys from envSchema',
    });
  }
  for (const key of apiSchemaKeys) {
    if (!apiTemplateKeys.has(key)) {
      findings.push({
        check: 'api-env',
        file: 'apps/api/.env.example',
        message: `missing API environment key "${key}" defined in apps/api/src/lib/env.ts`,
      });
    }
  }

  // 3. Web env template parity (apps/web/.gitignore + apps/web/.env.example vs apps/web code).
  const gitignoreLines = input.webGitignoreContent.split('\n').map((l) => l.trim());
  if (!gitignoreLines.includes('!.env.example')) {
    findings.push({
      check: 'web-env',
      file: 'apps/web/.gitignore',
      message: 'missing "!.env.example" exception so apps/web/.env.example stays tracked',
    });
  }
  const webTemplateKeys = extractEnvTemplateKeys(input.webEnvExampleContent);
  for (const key of input.webEnvKeysInCode) {
    if (!webTemplateKeys.has(key)) {
      findings.push({
        check: 'web-env',
        file: 'apps/web/.env.example',
        message: `missing web environment key "${key}" read in apps/web`,
      });
    }
  }

  // 4. Root package.json scripts parity in docs/AGENT_CONTEXT.md.
  const agentContext = input.docs['docs/AGENT_CONTEXT.md'] ?? '';
  for (const scriptName of input.rootPackageScripts) {
    if (!agentContext.includes(`bun run ${scriptName}`)) {
      findings.push({
        check: 'scripts',
        file: 'docs/AGENT_CONTEXT.md',
        message: `missing documentation for root script "bun run ${scriptName}"`,
      });
    }
  }

  return findings;
}

function loadCurrentInput(repoRoot: string): OnboardingAuditInput {
  const docs: Record<string, string> = {};
  for (const docPath of ACTIVE_ONBOARDING_DOCS) {
    const absPath = join(repoRoot, docPath);
    if (existsSync(absPath)) {
      docs[docPath] = readFileSync(absPath, 'utf8');
    }
  }

  const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
  };

  const webEnvExamplePath = join(repoRoot, 'apps/web/.env.example');
  const apiEnvExamplePath = join(repoRoot, 'apps/api/.env.example');

  return {
    repoRoot,
    docs,
    apiEnvSchemaSource: readFileSync(join(repoRoot, 'apps/api/src/lib/env.ts'), 'utf8'),
    apiEnvExampleContent: existsSync(apiEnvExamplePath)
      ? readFileSync(apiEnvExamplePath, 'utf8')
      : '',
    webGitignoreContent: readFileSync(join(repoRoot, 'apps/web/.gitignore'), 'utf8'),
    webEnvExampleContent: existsSync(webEnvExamplePath)
      ? readFileSync(webEnvExamplePath, 'utf8')
      : '',
    webEnvKeysInCode: collectWebEnvKeysFromDisk(repoRoot),
    rootPackageScripts: Object.keys(pkg.scripts ?? {}),
  };
}

if (import.meta.main) {
  const input = loadCurrentInput(REPO_ROOT);

  // Built-in negative controls: removing an env key, breaking a link, or omitting a script must fail.
  const controlMissingApiEnv = checkOnboarding({
    ...input,
    apiEnvExampleContent: input.apiEnvExampleContent.replace(/PG_TIMEZONE=.*\n?/g, ''),
  });
  const controlMissingWebEnv = checkOnboarding({
    ...input,
    webEnvExampleContent: input.webEnvExampleContent.replace(/NEXT_PUBLIC_API_URL=.*\n?/g, ''),
  });
  const controlBrokenLink = checkOnboarding({
    ...input,
    docs: {
      ...input.docs,
      'README.md': `${input.docs['README.md'] ?? ''}\n[Broken](docs/does-not-exist.md)\n`,
    },
  });
  const controlMissingScript = checkOnboarding({
    ...input,
    docs: {
      ...input.docs,
      'docs/AGENT_CONTEXT.md': (input.docs['docs/AGENT_CONTEXT.md'] ?? '').replaceAll(
        'bun run check:onboarding',
        'bun run removed-placeholder',
      ),
    },
  });

  if (
    controlMissingApiEnv.length === 0 ||
    controlMissingWebEnv.length === 0 ||
    controlBrokenLink.length === 0 ||
    controlMissingScript.length === 0
  ) {
    console.error('onboarding audit: negative control failed; the onboarding guard is broken');
    process.exit(1);
  }

  const findings = checkOnboarding(input);
  if (findings.length > 0) {
    console.error(`onboarding audit: ${findings.length} drift finding(s)`);
    for (const finding of findings) {
      console.error(`  [${finding.check}] ${finding.file}: ${finding.message}`);
    }
    process.exit(1);
  }

  const apiKeyCount = extractApiEnvSchemaKeys(input.apiEnvSchemaSource).length;
  console.log(
    `onboarding audit: OK - ${ACTIVE_ONBOARDING_DOCS.length} active doc(s), ${apiKeyCount} API env key(s), ${input.webEnvKeysInCode.length} web env key(s), ${input.rootPackageScripts.length} root script(s)`,
  );
}
