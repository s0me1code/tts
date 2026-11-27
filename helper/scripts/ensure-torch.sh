#!/usr/bin/env bash
# Install the Torch wheel that matches this machine's GPU vendor.
# Safe to re-run. Does not change Kokoro model weights.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ ! -d .venv ]]; then
  echo "error: helper/.venv missing. Create it first:" >&2
  echo "  uv venv --python 3.12 .venv && source .venv/bin/activate && uv pip install -r requirements.txt" >&2
  exit 1
fi
# shellcheck disable=SC1091
source .venv/bin/activate

detect_vendor() {
  # Prefer sysfs PCI vendors for display controllers.
  local vendors=""
  local path vendor class
  for path in /sys/bus/pci/devices/*; do
    [[ -r "$path/class" && -r "$path/vendor" ]] || continue
    class="$(cat "$path/class" 2>/dev/null || true)"
    # 0x030000 VGA, 0x030200 3D controller
    case "$class" in
      0x030000|0x030200) ;;
      *) continue ;;
    esac
    vendor="$(cat "$path/vendor" 2>/dev/null || true)"
    vendors+=" $vendor"
  done

  if [[ "$vendors" == *"0x10de"* ]]; then
    echo nvidia
    return
  fi
  if [[ "$vendors" == *"0x1002"* ]]; then
    echo amd
    return
  fi
  echo cpu
}

warn_groups() {
  if [[ "$(uname -s)" != "Linux" ]]; then
    return
  fi
  if [[ ! -e /dev/kfd ]]; then
    return
  fi
  if id -nG "$USER" 2>/dev/null | tr ' ' '\n' | grep -qx render; then
    return
  fi
  # kfd is often owned by group render
  local mode
  mode="$(stat -c '%a' /dev/kfd 2>/dev/null || true)"
  if [[ "$mode" == "666" || "$mode" == "666"* ]]; then
    return
  fi
  echo "warning: user '$USER' is not in group 'render'. AMD ROCm may fail to open /dev/kfd." >&2
  echo "         Fix: sudo usermod -aG render,video $USER && re-login" >&2
}

VENDOR="$(detect_vendor)"
echo "detected GPU vendor: $VENDOR"

case "$VENDOR" in
  nvidia)
    echo "installing CUDA Torch…"
    uv pip uninstall -y torch torchvision torchaudio pytorch-triton-rocm 2>/dev/null || true
    uv pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu124
    ;;
  amd)
    warn_groups
    if [[ ! -e /dev/kfd ]]; then
      echo "warning: /dev/kfd missing. Install/load AMD ROCm (amdkfd) before GPU inference will work." >&2
    fi
    echo "installing ROCm Torch (AMD)…"
    uv pip uninstall -y torch torchvision torchaudio 2>/dev/null || true
    # Public wheels track ROCm 6.4; works with many ROCm 6.x/7.x host stacks for inference.
    uv pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/rocm6.4
    ;;
  *)
    echo "installing CPU Torch…"
    uv pip uninstall -y torch torchvision torchaudio pytorch-triton-rocm 2>/dev/null || true
    uv pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cpu
    ;;
esac

python - <<'PY'
import json
import torch
from app.hardware import hardware_snapshot

print("torch", torch.__version__)
print("cuda_available", torch.cuda.is_available())
print("hip", getattr(torch.version, "hip", None))
print(json.dumps(hardware_snapshot(), indent=2))
if any(w.get("code") for w in hardware_snapshot().get("warnings", [])):
    raise SystemExit(0)
PY

echo "done."
