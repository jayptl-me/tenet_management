#!/usr/bin/env bash
# Exact-sha grade entry point. The 2026-12-03 false-red build came from
# exporting NODE_ENV from apps/api/.env into the Next.js web build. Every web
# command below is therefore invoked literally with NODE_ENV removed. There is
# deliberately no retry path: a failed gate is red.
set -u
cd "$(dirname "$0")/.."

unset NODE_ENV
if [ -n "${NODE_ENV:-}" ]; then
  echo "NODE_ENV leaked into web grade environment" >&2
  exit 97
fi

bun install --frozen-lockfile
code=$?
echo "INSTALL:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

cd apps/api && bun run typecheck
code=$?
cd ../..
echo "API_TYPECHECK:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

cd apps/api && bun run lint
code=$?
cd ../..
echo "API_LINT:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

cd apps/api && bunx prettier --check "src/**/*.ts"
code=$?
cd ../..
echo "API_FORMAT:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

cd apps/api && RESEND_API_KEY=re_demo bun --env-file=.env run test
code=$?
cd ../..
echo "API_TEST:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

env -u NODE_ENV bun run --cwd apps/web typecheck
code=$?
echo "WEB_TYPECHECK:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

env -u NODE_ENV bun run --cwd apps/web lint
code=$?
echo "WEB_LINT:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

env -u NODE_ENV bunx prettier --check .
code=$?
echo "WEB_FORMAT:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

env -u NODE_ENV bun run --cwd apps/web test:unit
code=$?
echo "WEB_TEST:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

env -u NODE_ENV bun run --cwd apps/web build
code=$?
echo "WEB_BUILD:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

cd mobile && flutter pub get
code=$?
cd ..
echo "FLUTTER_PUB:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

cd mobile && flutter analyze
code=$?
cd ..
echo "FLUTTER_ANALYZE:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

cd mobile && flutter test
code=$?
cd ..
echo "FLUTTER_TEST:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

echo "GRADE:0"
