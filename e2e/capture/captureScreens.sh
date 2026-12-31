#!/usr/bin/env bash
# Captures every screen of the app from the real local worker at 1280 px and
# 390 px into the directory given as the argument, then prints per screen the
# file, HTTP errors, console errors and whether the page is wider than the
# viewport. The images are written outside the repository's tracked files.
set -euo pipefail
if [ "$#" -ne 1 ]; then
	echo "usage: pnpm capture:screens <output-directory>" >&2
	exit 2
fi
mkdir -p "$1"
OUT="$(cd "$1" && pwd)"
cd "$(dirname "$0")/../.."
CAPTURE_DIR="$OUT" exec pnpm exec playwright test -c playwright.capture.config.ts
