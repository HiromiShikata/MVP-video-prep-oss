#!/usr/bin/env bash
# Captures every screen of the app from the real local worker at 1280 px and
# 390 px into the directory given as the first argument, then prints per screen
# the file, HTTP errors, console errors and whether the page is wider than the
# viewport. With a second argument, the screens show the content of that
# directory (content.json and its media); without it, neutral values are used.
# The images are written outside the repository's tracked files.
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
