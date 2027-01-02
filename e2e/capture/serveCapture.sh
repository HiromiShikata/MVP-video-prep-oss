#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
PORT="${REAL_SERVER_PORT:-8787}"
SUPER_ADMIN_NAME="Example SuperAdmin"
ANSWERS=()
if [ -n "${CAPTURE_CONTENT_DIR:-}" ]; then
	SUPER_ADMIN_NAME="運営管理者"
	ANSWERS=(--var "STYLECUT_FAKE_AI_ANSWERS:$(pnpm exec tsx e2e/capture/printFakeAiAnswers.ts "$CAPTURE_CONTENT_DIR")")
fi
pnpm build:web
rm -rf .wrangler/state
pnpm exec wrangler d1 migrations apply DB --local --config wrangler.e2e.toml
STYLECUT_SUPER_ADMIN_EMAIL="superadmin@example.com" \
STYLECUT_SUPER_ADMIN_NAME="$SUPER_ADMIN_NAME" \
STYLECUT_SUPER_ADMIN_PASSWORD="e2e-super-admin-1" \
pnpm exec tsx scripts/createFirstSuperAdmin.ts
exec pnpm exec wrangler dev --config wrangler.e2e.toml --local --ip 127.0.0.1 --port "$PORT" "${ANSWERS[@]}"
