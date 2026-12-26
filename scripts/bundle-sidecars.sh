#!/usr/bin/env bash
set -euo pipefail

# Stage all Sidecar binaries into resources/bin/<arch> so electron-builder
# bundles them directly inside OmniDownloader.app/Contents/Resources/bin/.
# Result: end users NEVER need to download any external dependency.

ARCH="${1:-arm64}"
STAGE_DIR="$(pwd)/resources/bin/${ARCH}"
mkdir -p "$STAGE_DIR"

echo "==> Staging Sidecar binaries for arch: ${ARCH} -> ${STAGE_DIR}"

copy_if_found() {
  local name="$1"
  local src=""
  if command -v "$name" >/dev/null 2>&1; then
    src="$(command -v "$name")"
  elif [ -x "/opt/homebrew/bin/${name}" ]; then
    src="/opt/homebrew/bin/${name}"
  elif [ -x "/usr/local/bin/${name}" ]; then
    src="/usr/local/bin/${name}"
  fi

  if [ -n "$src" ]; then
    cp -f "$src" "${STAGE_DIR}/${name}"
    chmod +x "${STAGE_DIR}/${name}"
    echo "  [OK]   ${name} <- ${src}"
    return 0
  else
    echo "  [MISS] ${name} (not found on build machine)"
    return 1
  fi
}

MISSING=0
for bin in aria2c ffmpeg yt-dlp deno N_m3u8DL-RE BBDown; do
  if ! copy_if_found "$bin"; then
    MISSING=$((MISSING + 1))
  fi
done

echo ""
if [ "$MISSING" -gt 0 ]; then
  echo "Notice: ${MISSING} binary(ies) not yet present in ${STAGE_DIR}."
  echo "Install them on the BUILD machine (never on the end user's machine) and re-run:"
  echo "  npm run stage:sidecars"
else
  echo "All Sidecar binaries staged cleanly. Ready for: npm run build:mac"
fi
