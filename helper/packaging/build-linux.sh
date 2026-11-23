#!/usr/bin/env bash
# Build Linux one-file binary and stage it for the website downloads folder.
set -euo pipefail

HELPER_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "${HELPER_ROOT}/.." && pwd)"
VERSION="$(tr -d '[:space:]' <"${HELPER_ROOT}/VERSION")"
OUT_DIR="${REPO_ROOT}/website/public/downloads"
ARCH="$(uname -m)"
case "${ARCH}" in
  x86_64|amd64) ARCH_TAG="x64" ;;
  aarch64|arm64) ARCH_TAG="arm64" ;;
  *) ARCH_TAG="${ARCH}" ;;
esac

cd "${HELPER_ROOT}"
if [[ ! -d .venv ]]; then
  python3 -m venv .venv
fi
# shellcheck disable=SC1091
source .venv/bin/activate
pip install -q -r requirements.txt

pyinstaller --noconfirm packaging/tts-helper.spec

mkdir -p "${OUT_DIR}"
ARTIFACT="${OUT_DIR}/tts-helper-linux-${ARCH_TAG}"
cp -f "${HELPER_ROOT}/dist/tts-helper" "${ARTIFACT}"
chmod +x "${ARTIFACT}"
cp -f "${HELPER_ROOT}/packaging/install-linux.sh" "${OUT_DIR}/install-linux.sh"
chmod +x "${OUT_DIR}/install-linux.sh"

# Stable name used by the website download CTA (+ versioned copy).
STABLE_TAR="tts-helper-linux-${ARCH_TAG}.tar.gz"
VERSIONED_TAR="tts-helper-${VERSION}-linux-${ARCH_TAG}.tar.gz"
# Pack with short names so extract + ./install-linux.sh ./tts-helper-linux-x64 works.
STAGE="$(mktemp -d)"
cp -f "${ARTIFACT}" "${STAGE}/tts-helper-linux-${ARCH_TAG}"
cp -f "${OUT_DIR}/install-linux.sh" "${STAGE}/install-linux.sh"
tar -C "${STAGE}" -czf "${OUT_DIR}/${STABLE_TAR}" \
  "tts-helper-linux-${ARCH_TAG}" \
  install-linux.sh
cp -f "${OUT_DIR}/${STABLE_TAR}" "${OUT_DIR}/${VERSIONED_TAR}"
rm -rf "${STAGE}"

echo "Built ${ARTIFACT}"
echo "Tarball ${OUT_DIR}/${STABLE_TAR}"

