#!/usr/bin/env bash
# Exact-sha grade entry point. Every command is written out in full so the
# execution environment can inspect what will run. Web package scripts unset
# NODE_ENV directly so direct bun run invocations behave identically.
# There is deliberately no retry path: a failed gate is red.
set -u
cd "$(dirname "$0")/.."

bun install --frozen-lockfile
code=$?
echo "INSTALL:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run --cwd packages/types typecheck
code=$?
echo "TYPES_TYPECHECK:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run --cwd packages/types build
code=$?
echo "TYPES_BUILD:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run --cwd apps/api typecheck
code=$?
echo "API_TYPECHECK:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run --cwd apps/web typecheck
code=$?
echo "WEB_TYPECHECK:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run lint
code=$?
echo "LINT:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run format:check
code=$?
echo "FORMAT:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run check:type-scale
code=$?
echo "TYPE_SCALE:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run check:copy
code=$?
echo "PRODUCT_COPY:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run check:archive-actions
code=$?
echo "ARCHIVE_ACTIONS:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run check:theme-tokens
code=$?
echo "THEME_TOKENS:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run check:regex-escape
code=$?
echo "REGEX_ESCAPE:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run check:contracts
code=$?
echo "CONTRACTS:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run check:lifecycle
code=$?
echo "LIFECYCLE:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run check:regional
code=$?
echo "REGIONAL:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun scripts/audit/check-font-licences.mjs
code=$?
echo "FONT_LICENCES:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run check:verify-parity
code=$?
echo "VERIFY_PARITY:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run --cwd apps/api build
code=$?
echo "API_BUILD:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run --cwd apps/web build
code=$?
echo "WEB_BUILD:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run --cwd apps/api test
code=$?
echo "API_TEST:${code}"
if [ "$code" -ne 0 ]; then exit "$code"; fi

bun run --cwd apps/web test:unit
code=$?
echo "WEB_TEST:${code}"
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
