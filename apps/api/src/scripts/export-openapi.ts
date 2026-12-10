import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '@scalar/openapi-parser';

// Provide safe defaults so OpenAPI generation runs offline without .env or MongoDB.
process.env.MONGODB_URI ??= 'mongodb://127.0.0.1:27017/pg_openapi_export';
process.env.JWT_ACCESS_SECRET ??= 'openapi-export-placeholder-access-secret-32chars';
process.env.JWT_REFRESH_SECRET ??= 'openapi-export-placeholder-refresh-secret-32chars';

const { createApp } = await import('../app.js');
const { OPENAPI_DOC_CONFIG } = await import('../lib/openapi.js');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../../../..');
const outputPath = process.argv[2] ? path.resolve(process.argv[2]) : path.join(repoRoot, 'openapi.json');

const app = createApp();
const doc = app.getOpenAPI31Document(OPENAPI_DOC_CONFIG);

// Validate generated OpenAPI 3.1 specification
const validation = await validate(doc as unknown as Record<string, unknown>);
if (!validation.valid) {
  console.error('OpenAPI 3.1 validation failed:');
  for (const err of validation.errors ?? []) {
    console.error(` - ${err.message}`);
  }
  process.exit(1);
}

// Count total HTTP operations under /api/v1
const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options']);
let endpointCount = 0;
const paths = (doc.paths ?? {}) as Record<string, Record<string, unknown>>;
for (const [routePath, pathItem] of Object.entries(paths)) {
  if (!routePath.startsWith('/api/v1/')) {
    console.error(`Unexpected path outside /api/v1: ${routePath}`);
    process.exit(1);
  }
  for (const method of Object.keys(pathItem)) {
    if (HTTP_METHODS.has(method.toLowerCase())) {
      endpointCount++;
    }
  }
}

const serialized = `${JSON.stringify(doc, null, 2)}\n`;
fs.writeFileSync(outputPath, serialized, 'utf8');

console.log(
  `Exported valid OpenAPI ${doc.openapi} spec (${Object.keys(paths).length} paths, ${endpointCount} operations) -> ${path.relative(repoRoot, outputPath)}`,
);
