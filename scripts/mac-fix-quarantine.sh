#!/usr/bin/env bash
set -euo pipefail

APP_PATH="${1:-/Applications/OmniDownloader.app}"

if [ ! -d "$APP_PATH" ]; then
  echo "Error: App bundle not found at $APP_PATH" >&2
  exit 1
fi

echo "Removing macOS Gatekeeper quarantine attribute from: $APP_PATH"
xattr -cr "$APP_PATH"
echo "Done. You can now launch OmniDownloader normally."
