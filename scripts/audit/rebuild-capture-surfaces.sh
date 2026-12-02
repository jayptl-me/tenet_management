#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
SHA="$(git rev-parse HEAD)"
SOURCE_SHA="$(git log -1 --format=%H -- apps/web/src mobile/lib apps/api/src packages)"
CAPTURE_DIR="${CAPTURE_DIR:-docs/audit/captures/2026-12-01}"
SOURCE_DIRTY="$(git status --porcelain -- apps/web/src mobile/lib apps/api/src)"
if [ -n "$SOURCE_DIRTY" ]; then
  echo "capture build refused: product source is not the exact HEAD tree" >&2
  echo "$SOURCE_DIRTY" >&2
  exit 1
fi
mkdir -p "$CAPTURE_DIR"
# Stop dev servers as well as their listening children. Killing only the
# child lets a long-lived `next dev` parent respawn it and keep the port, which
# makes the capture silently photograph an old server.
pkill -f "apps/web/node_modules/.bin/next dev" 2>/dev/null || true
for port in 3000 8080; do
  for attempt in 1 2 3; do
    pids="$(fuser "$port"/tcp 2>/dev/null | tr -s ' ' '\n' | grep -E '^[0-9]+$' || true)"
    if [ -z "$pids" ]; then break; fi
    kill $pids 2>/dev/null || true
    sleep 1
    pids="$(fuser "$port"/tcp 2>/dev/null | tr -s ' ' '\n' | grep -E '^[0-9]+$' || true)"
    if [ -n "$pids" ]; then kill -9 $pids 2>/dev/null || true; fi
  done
done
sleep 2
for port in 3000 8080; do
  if fuser "$port"/tcp >/dev/null 2>&1; then
    echo "capture build refused: port $port is still occupied" >&2
    exit 1
  fi
done
if [ -d apps/web/.next ]; then mv apps/web/.next "/tmp/tenet-next-backup-$SHA-$(date +%s)"; fi
(cd apps/web && bun run build)
(cd apps/web && nohup bun run start >/tmp/tenet-capture-admin.log 2>&1 & echo $! >/tmp/tenet-capture-admin.pid)
for i in $(seq 1 90); do
  listener="$(fuser 3000/tcp 2>/dev/null | tr -s ' ' '\n' | grep -E '^[0-9]+$' || true)"
  if [ -n "$listener" ] && curl -fsS http://localhost:3000/login >/dev/null 2>&1; then break; fi
  sleep 1
  if [ "$i" = 90 ]; then echo "admin capture server did not start" >&2; exit 1; fi
done
admin_listener="$(fuser 3000/tcp 2>/dev/null | tr -s ' ' '\n' | grep -E '^[0-9]+$' | head -1)"
if [ -z "$admin_listener" ]; then echo "admin capture server has no listener" >&2; exit 1; fi
echo "$admin_listener" > /tmp/tenet-capture-admin.pid
(cd mobile && flutter build web --release --dart-define=API_BASE_URL=http://localhost:8000/api/v1)
nohup python3 -m http.server 8080 --bind 127.0.0.1 --directory mobile/build/web >/tmp/tenet-capture-portal.log 2>&1 & echo $! >/tmp/tenet-capture-portal.pid
for i in $(seq 1 30); do
  curl -fsS http://localhost:8080/ >/dev/null 2>&1 && break
  sleep 1
  if [ "$i" = 30 ]; then echo "portal capture server did not start" >&2; exit 1; fi
done
{
  echo "sha: $SHA"
  echo "source_sha: $SOURCE_SHA"
  echo "built_at: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "admin_command: mv apps/web/.next /tmp/tenet-next-backup-<sha>-<time> && (cd apps/web && bun run build) && (cd apps/web && bun run start)"
  echo "portal_command: (cd mobile && flutter build web --release --dart-define=API_BASE_URL=http://localhost:8000/api/v1) && python3 -m http.server 8080 --directory mobile/build/web"
  echo "admin_pid: $(cat /tmp/tenet-capture-admin.pid)"
  echo "portal_pid: $(cat /tmp/tenet-capture-portal.pid)"
} > "$CAPTURE_DIR/BUILD.txt"
cat "$CAPTURE_DIR/BUILD.txt"
