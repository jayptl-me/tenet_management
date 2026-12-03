#!/usr/bin/env bash
# Exact-sha grade entry point. The 2026-12-03 false-red build came from
# exporting NODE_ENV from apps/api/.env into the Next.js web build; keep the API
# environment scoped to API commands and explicitly remove NODE_ENV from every
# web command. There is deliberately no retry path: a failed gate is red.
set -u
cd "$(dirname "$0")/.."

run() {
  local name="$1"
  shift
  "$@"
  local code=$?
  echo "${name}:${code}"
  if [ "$code" -ne 0 ]; then
    exit "$code"
  fi
}

web() {
  # Fail fast if NODE_ENV survives into a web command; Next treats a
  # non-standard value as a different React/runtime environment.
  env -u NODE_ENV bash -c 'if [ -n "${NODE_ENV+x}" ]; then echo "NODE_ENV leaked into web grade environment" >&2; exit 97; fi; exec "$@"' bash "$@"
}

run INSTALL bun install --frozen-lockfile
run API_TYPECHECK bun run --cwd apps/api typecheck
run API_LINT bun run --cwd apps/api lint
run API_FORMAT bash -c 'cd apps/api && bunx prettier --check "src/**/*.ts"'
run API_TEST bash -c 'set -a; source apps/api/.env >/dev/null 2>&1; set +a; export RESEND_API_KEY=re_demo; cd apps/api; exec bun run test'
run WEB_TYPECHECK web bun run --cwd apps/web typecheck
run WEB_LINT web bun run --cwd apps/web lint
run WEB_FORMAT web bunx prettier --check .
run WEB_TEST web bun run --cwd apps/web test:unit
run WEB_BUILD web bun run --cwd apps/web build
run FLUTTER_PUB bash -c 'cd mobile && exec flutter pub get'
run FLUTTER_ANALYZE bash -c 'cd mobile && exec flutter analyze'
run FLUTTER_TEST bash -c 'cd mobile && exec flutter test'
