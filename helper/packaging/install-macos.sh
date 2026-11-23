#!/usr/bin/env bash
# Install TTS Helper .app (or binary) and register tts-helper:// via LaunchServices-friendly Info.plist app.
set -euo pipefail

BINARY="${1:-}"
if [[ -z "${BINARY}" || ! -e "${BINARY}" ]]; then
  echo "Usage: $0 /path/to/tts-helper[.app]" >&2
  exit 1
fi

INSTALL_DIR="${HOME}/Applications"
APP_DIR="${INSTALL_DIR}/TTS Helper.app"
mkdir -p "${INSTALL_DIR}"

# Stop previous instance (best-effort).
pkill -f "TTS Helper" 2>/dev/null || true
pkill -f "tts-helper" 2>/dev/null || true

if [[ -d "${BINARY}" && "${BINARY}" == *.app ]]; then
  rm -rf "${APP_DIR}"
  cp -R "${BINARY}" "${APP_DIR}"
else
  # Wrap bare binary in a minimal .app with CFBundleURLTypes for tts-helper://
  rm -rf "${APP_DIR}"
  mkdir -p "${APP_DIR}/Contents/MacOS" "${APP_DIR}/Contents/Resources"
  install -m 755 "${BINARY}" "${APP_DIR}/Contents/MacOS/tts-helper"
  cat >"${APP_DIR}/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key>
  <string>tts-helper</string>
  <key>CFBundleIdentifier</key>
  <string>app.tts.helper</string>
  <key>CFBundleName</key>
  <string>TTS Helper</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleURLTypes</key>
  <array>
    <dict>
      <key>CFBundleURLName</key>
      <string>TTS Helper</string>
      <key>CFBundleURLSchemes</key>
      <array>
        <string>tts-helper</string>
      </array>
    </dict>
  </array>
  <key>LSUIElement</key>
  <true/>
</dict>
</plist>
PLIST
fi

open "${APP_DIR}"
echo "Installed TTS Helper to ${APP_DIR}"
echo "Protocol handler: tts-helper://"
