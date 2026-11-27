#!/usr/bin/env bash
# Install qwen-asr + qwen-tts in one venv despite conflicting transformers pins.
# Both packages work with transformers 4.57.6 (install ASR first, TTS with --no-deps).
# Requires a matching Torch stack first: ./scripts/ensure-torch.sh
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

if ! python -c "import torch" 2>/dev/null; then
  echo "error: Torch missing. Run ./scripts/ensure-torch.sh first." >&2
  exit 1
fi

echo "Installing qwen-asr (brings transformers==4.57.6)…"
uv pip install "qwen-asr>=0.0.6"

echo "Installing qwen-tts without resolving deps (reuse ASR transformers)…"
uv pip install "qwen-tts" --no-deps
# TTS runtime extras that --no-deps skips. Do NOT install torch/torchaudio here —
# those come from ensure-torch.sh so CUDA/ROCm wheels stay matched.
uv pip install \
  "qwen-omni-utils" \
  "einops" \
  "librosa" \
  "onnxruntime" \
  "soundfile" \
  "numpy"

python - <<'PY'
from qwen_tts import Qwen3TTSModel
from qwen_asr import Qwen3ForcedAligner
print("qwen-tts + qwen-asr import ok")
PY

echo "Done. Install model weights via the helper: qwen3-tts-0.6b and optional qwen3-forcedaligner-0.6b."
