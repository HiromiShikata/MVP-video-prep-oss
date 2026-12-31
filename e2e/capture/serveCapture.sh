#!/usr/bin/env bash
# Starts the real worker for the capture: the same steps as e2e/real/serve.sh,
# and the fake AI answers taken from the content directory when the capture
# gets one. The answers are passed as a variable, never written into the
# repository.
set -euo pipefail
cd "$(dirname "$0")/../.."
PORT="${REAL_SERVER_PORT:-8787}"
ANSWERS=()
if [ -n "${CAPTURE_CONTENT_DIR:-}" ]; then
	ANSWERS=(--var "STYLECUT_FAKE_AI_ANSWERS:$(pnpm exec tsx e2e/capture/printFakeAiAnswers.ts "$CAPTURE_CONTENT_DIR")")
fi
pnpm build:web
rm -rf .wrangler/state
pnpm exec wrangler d1 migrations apply DB --local --config wrangler.e2e.toml
STYLECUT_SUPER_ADMIN_EMAIL="superadmin@example.com" \
STYLECUT_SUPER_ADMIN_NAME="Example SuperAdmin" \
STYLECUT_SUPER_ADMIN_PASSWORD="e2e-super-admin-1" \
pnpm exec tsx scripts/createFirstSuperAdmin.ts
exec pnpm exec wrangler dev --config wrangler.e2e.toml --local --ip 127.0.0.1 --port "$PORT" "${ANSWERS[@]}"
