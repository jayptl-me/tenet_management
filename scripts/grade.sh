#!/usr/bin/env bash
# Exact-sha grade entry point. Every command is written out in full so the
# execution environment can inspect what will run. Web commands explicitly
# remove NODE_ENV because a leaked non-standard value changes the Next runtime.
# There is deliberately no retry path: a failed gate is red.
set -u
cd "$(dirname "$0")/.."

bun install --frozen-lockfile
code=$?
echo "INSTALL:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run --cwd apps/api typecheck
code=$?
echo "API_TYPECHECK:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run --cwd apps/api lint
code=$?
echo "API_LINT:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

(
  cd apps/api || exit 98
  bunx prettier --check "src/**/*.ts"
)
code=$?
echo "API_FORMAT:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

(
  export RESEND_API_KEY=re_demo
  cd apps/api || exit 98
  bun run test
)
code=$?
echo "API_TEST:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun scripts/audit/check-font-licences.mjs
code=$?
echo "FONT_LICENCES:${code}"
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

(
  cd mobile || exit 98
  flutter pub get
)
code=$?
echo "FLUTTER_PUB:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

(
  cd mobile || exit 98
  flutter analyze
)
code=$?
echo "FLUTTER_ANALYZE:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

(
  cd mobile || exit 98
  flutter test
)
code=$?
echo "FLUTTER_TEST:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi
