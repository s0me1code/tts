#!/usr/bin/env bash
# Install the Linux tts-helper binary + tts-helper:// protocol handler.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Binary may sit next to this script (release tarball) or be passed as $1.
BINARY="${1:-}"
if [[ -z "${BINARY}" ]]; then
  for candidate in \
    "${SCRIPT_DIR}/tts-helper" \
    "${SCRIPT_DIR}/tts-helper-linux-x64" \
    "${SCRIPT_DIR}/tts-helper-linux-arm64" \
    "${SCRIPT_DIR}/../dist/tts-helper"
  do
    if [[ -x "${candidate}" ]]; then
      BINARY="${candidate}"
      break
    fi
  done
fi
if [[ -z "${BINARY}" || ! -x "${BINARY}" ]]; then
  echo "Usage: $0 /path/to/tts-helper" >&2
  exit 1
fi


INSTALL_DIR="${HOME}/.local/share/tts-helper"
BIN_DIR="${HOME}/.local/bin"
APPS_DIR="${HOME}/.local/share/applications"

mkdir -p "${INSTALL_DIR}" "${BIN_DIR}" "${APPS_DIR}"

# Stop previous instance if running (best-effort).
if command -v pkill >/dev/null 2>&1; then
  pkill -f "${INSTALL_DIR}/tts-helper" 2>/dev/null || true
fi

install -m 755 "${BINARY}" "${INSTALL_DIR}/tts-helper"
ln -sfn "${INSTALL_DIR}/tts-helper" "${BIN_DIR}/tts-helper"

DESKTOP_FILE="${APPS_DIR}/tts-helper.desktop"
cat >"${DESKTOP_FILE}" <<EOF
[Desktop Entry]
Name=TTS Helper
Comment=Local TTS helper for the TTS website
Exec=${INSTALL_DIR}/tts-helper %u
Icon=application-x-executable
Terminal=false
Type=Application
Categories=Utility;
StartupNotify=false
MimeType=x-scheme-handler/tts-helper;
EOF

# Register tts-helper:// so the website can open the helper.
if command -v xdg-mime >/dev/null 2>&1; then
  xdg-mime default tts-helper.desktop x-scheme-handler/tts-helper
fi
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "${APPS_DIR}" 2>/dev/null || true
fi

echo "Installed TTS Helper to ${INSTALL_DIR}/tts-helper"
echo "Protocol handler: tts-helper://"
echo "Starting helper…"
nohup "${INSTALL_DIR}/tts-helper" >/dev/null 2>&1 &
echo "Done. Check the website header for Helper connected."
