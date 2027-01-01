#!/usr/bin/env bash
# Starts the local worker with the fake Workers AI entry, from the repository root.
# The SuperAdmin password below is a test-only value for this local run.
# Usage: start-server.sh <answers.json> <port> <daily-limit-minutes or empty> <log file>
set -euo pipefail
ANSWERS_FILE="$1"; PORT="$2"; LIMIT="${3:-}"; LOG="$4"
cd "$(dirname "$0")/.."
rm -rf .wrangler/state
pnpm exec wrangler d1 migrations apply DB --local --config wrangler.e2e.toml
STYLECUT_SUPER_ADMIN_EMAIL="superadmin@example.com" \
STYLECUT_SUPER_ADMIN_NAME="Example SuperAdmin" \
STYLECUT_SUPER_ADMIN_PASSWORD="acceptance-only-super-admin-password" \
pnpm exec tsx scripts/createFirstSuperAdmin.ts
VARS=(--var "STYLECUT_FAKE_AI_ANSWERS:$(jq -c . "$ANSWERS_FILE")")
if [ -n "$LIMIT" ]; then VARS+=(--var "TRANSCRIPTION_DAILY_LIMIT_MINUTES:$LIMIT"); fi
# Retention deletion runs only when the server is started with this flag (test-only value).
if [ "${RETENTION_FLAG:-}" = "true" ]; then VARS+=(--var "RETENTION_DELETION_ENABLED:true"); fi
nohup pnpm exec wrangler dev --config wrangler.e2e.toml --local --ip 127.0.0.1 --port "$PORT" "${VARS[@]}" > "$LOG" 2>&1 &
echo "server pid $!"
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/api/health" || true)
  if [ "$code" = "200" ]; then echo "server ready after $((i*2))s"; exit 0; fi
  sleep 2
done
echo "server not ready" >&2; tail -n 60 "$LOG" >&2; exit 1
