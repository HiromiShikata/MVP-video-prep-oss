#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
PORT="${REAL_SERVER_PORT:-8787}"
pnpm build:web
rm -rf .wrangler/state
pnpm exec wrangler d1 migrations apply DB --local --config wrangler.e2e.toml
STYLECUT_SUPER_ADMIN_EMAIL="superadmin@example.com" \
STYLECUT_SUPER_ADMIN_NAME="Example SuperAdmin" \
STYLECUT_SUPER_ADMIN_PASSWORD="e2e-super-admin-1" \
pnpm exec tsx scripts/createFirstSuperAdmin.ts
exec pnpm exec wrangler dev --config wrangler.e2e.toml --local --ip 127.0.0.1 --port "$PORT"
