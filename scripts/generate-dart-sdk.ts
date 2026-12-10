import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const specPath = path.join(repoRoot, 'openapi.json');
const outDir = path.join(repoRoot, 'mobile', 'packages', 'pg_api_client');

const GENERATOR_VERSION = '7.12.0';
const JAR_URLS = [
  `https://maven-central.storage-download.googleapis.com/maven2/org/openapitools/openapi-generator-cli/${GENERATOR_VERSION}/openapi-generator-cli-${GENERATOR_VERSION}.jar`,
  `https://repo1.maven.org/maven2/org/openapitools/openapi-generator-cli/${GENERATOR_VERSION}/openapi-generator-cli-${GENERATOR_VERSION}.jar`,
];

if (!fs.existsSync(specPath)) {
  console.error('openapi.json not found. Run `bun run openapi:export` first.');
  process.exit(1);
}

/**
 * Down-convert OpenAPI 3.1 constructs (type arrays, anyOf/oneOf unions of primitives,
 * const values, inline array item enums, multipart free-form objects) into OpenAPI 3.0.3
 * equivalents so openapi-generator-cli's dart-dio + json_serializable produces clean Dart.
 */
function normalizeSchemaForDart(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(normalizeSchemaForDart);
  }
  if (!node || typeof node !== 'object') {
    return node;
  }

  const obj = { ...(node as Record<string, unknown>) };

  // Convert OpenAPI 3.1 `const` to `enum: [value]`
  if ('const' in obj) {
    const val = obj.const;
    delete obj.const;
    obj.enum = [val];
    if (!obj.type) {
      if (typeof val === 'string') obj.type = 'string';
      else if (typeof val === 'number') obj.type = Number.isInteger(val) ? 'integer' : 'number';
      else if (typeof val === 'boolean') obj.type = 'boolean';
    }
  }

  // Convert OpenAPI 3.1 `type: ["string", "null"]` -> `type: "string", nullable: true`
  if (Array.isArray(obj.type)) {
    const types = obj.type.filter((t) => t !== 'null');
    if (obj.type.includes('null')) {
      obj.nullable = true;
    }
    obj.type = types[0] ?? 'string';
  }

  // Collapse anyOf / oneOf unions of primitives or null into a single primitive schema
  for (const key of ['anyOf', 'oneOf'] as const) {
    if (Array.isArray(obj[key])) {
      const variants = (obj[key] as unknown[]).map((v) =>
        normalizeSchemaForDart(v),
      ) as Array<Record<string, unknown>>;
      const nonNull = variants.filter((v) => v.type !== 'null');
      const hasNull = variants.some((v) => v.type === 'null' || v.nullable === true);
      const allSamePrimitive =
        nonNull.length > 0 &&
        nonNull.every(
          (v) =>
            typeof v.type === 'string' &&
            ['string', 'number', 'integer', 'boolean'].includes(v.type) &&
            v.type === nonNull[0]!.type,
        );

      if (allSamePrimitive) {
        delete obj[key];
        obj.type = nonNull[0]!.type;
        if (hasNull) obj.nullable = true;
        // If every variant is a single-value string enum, merge them; keep numeric unions as plain integer/number
        if (nonNull[0]!.type === 'string' && nonNull.every((v) => Array.isArray(v.enum))) {
          obj.enum = nonNull.flatMap((v) => v.enum as unknown[]);
        }
      }
    }
  }

  // Strip `default` on enum/array/object properties because dart-dio json_serializable
  // emits non-constant default constructors/literals for them.
  if (
    'default' in obj &&
    (Array.isArray(obj.enum) || obj.type === 'array' || obj.type === 'object')
  ) {
    delete obj.default;
  }

  // Recursively normalize children
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'items' && v && typeof v === 'object' && !Array.isArray(v)) {
      const normalizedItem = normalizeSchemaForDart(v) as Record<string, unknown>;
      // Inline array item enums cause invalid generated type names in dart-dio json_serializable
      if (normalizedItem.type === 'string' && Array.isArray(normalizedItem.enum)) {
        delete normalizedItem.enum;
      }
      obj[k] = normalizedItem;
    } else if (k === 'multipart/form-data' && v && typeof v === 'object') {
      // openapi-generator-cli dart-dio rejects additionalProperties on multipart form schemas
      obj[k] = {
        schema: {
          type: 'object',
          properties: {
            file: { type: 'string', format: 'binary' },
          },
        },
      };
    } else {
      obj[k] = normalizeSchemaForDart(v);
    }
  }

  return obj;
}

async function ensureGeneratorJar(): Promise<string> {
  const cacheDir = path.join(os.homedir(), '.cache', 'openapi-generator');
  const jarPath = path.join(cacheDir, `openapi-generator-cli-${GENERATOR_VERSION}.jar`);
  if (fs.existsSync(jarPath) && fs.statSync(jarPath).size > 1_000_000) {
    return jarPath;
  }

  fs.mkdirSync(cacheDir, { recursive: true });
  let lastErr: unknown;
  for (const url of JAR_URLS) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} downloading ${url}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(jarPath, buf);
      return jarPath;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error('Failed to download openapi-generator-cli jar');
}

const rawSpec = JSON.parse(fs.readFileSync(specPath, 'utf8')) as Record<string, unknown>;
const dartCompatSpec = normalizeSchemaForDart(rawSpec) as Record<string, unknown>;
dartCompatSpec.openapi = '3.0.3';

const tmpSpecPath = path.join(os.tmpdir(), 'tenet-pg-openapi-dart-compat.json');
fs.writeFileSync(tmpSpecPath, JSON.stringify(dartCompatSpec, null, 2), 'utf8');

const jarPath = await ensureGeneratorJar();

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

execFileSync(
  'java',
  [
    '-jar',
    jarPath,
    'generate',
    '-i',
    tmpSpecPath,
    '-g',
    'dart-dio',
    '-o',
    outDir,
    '--skip-validate-spec',
    '--additional-properties',
    'pubName=pg_api_client,pubVersion=0.1.0,serializationLibrary=json_serializable,nullableFields=true',
  ],
  {
    cwd: repoRoot,
    stdio: 'inherit',
  },
);

fs.rmSync(tmpSpecPath, { force: true });

// Remove noisy/non-deterministic generator scaffolding
for (const noisy of ['.openapi-generator', '.gitignore', '.travis.yml', 'git_push.sh', 'test', 'doc']) {
  fs.rmSync(path.join(outDir, noisy), { recursive: true, force: true });
}

// Strip unused error_response.dart imports emitted by openapi-generator-cli dart-dio
const apiDir = path.join(outDir, 'lib', 'src', 'api');
if (fs.existsSync(apiDir)) {
  for (const file of fs.readdirSync(apiDir)) {
    if (!file.endsWith('.dart')) continue;
    const fp = path.join(apiDir, file);
    const content = fs
      .readFileSync(fp, 'utf8')
      .replace(/^import 'package:pg_api_client\/src\/model\/error_response\.dart';\n/gm, '');
    fs.writeFileSync(fp, content, 'utf8');
  }
}

// Ensure Dart >=3.8.0 so json_serializable null-aware elements parse cleanly
const pubspecPath = path.join(outDir, 'pubspec.yaml');
if (fs.existsSync(pubspecPath)) {
  const pubspec = fs
    .readFileSync(pubspecPath, 'utf8')
    .replace(/sdk:\s*['"]>=3\.5\.0\s*<4\.0\.0['"]/, "sdk: '>=3.8.0 <4.0.0'")
    .replace(/json_annotation:\s*['"]\^4\.9\.0['"]/, "json_annotation: '^4.12.0'");
  fs.writeFileSync(pubspecPath, pubspec, 'utf8');
}

// Generate json_serializable *.g.dart parts
execFileSync('dart', ['pub', 'get'], { cwd: outDir, stdio: 'inherit' });
execFileSync('dart', ['run', 'build_runner', 'build', '--delete-conflicting-outputs'], {
  cwd: outDir,
  stdio: 'inherit',
});

console.log(`Generated Dart Dio SDK -> ${path.relative(repoRoot, outDir)}`);
