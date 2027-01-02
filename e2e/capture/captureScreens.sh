#!/usr/bin/env bash
set -euo pipefail
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
	echo "usage: pnpm capture:screens <output-directory> [content directory]" >&2
	exit 2
fi
mkdir -p "$1"
OUT="$(cd "$1" && pwd)"
CONTENT=""
if [ "$#" -eq 2 ]; then
	CONTENT="$(cd "$2" && pwd)"
fi
cd "$(dirname "$0")/../.."
CAPTURE_DIR="$OUT" CAPTURE_CONTENT_DIR="$CONTENT" exec pnpm exec playwright test -c playwright.capture.config.ts
