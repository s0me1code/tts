/**
 * Browse-side affordability metadata keyed by model / engine.
 * Free-tier copy should match docs/voices-affordable-roadmap.md (re-check pricing).
 */

export type VoiceDelivery = "local" | "cloud" | "nc"

export type VoiceAffordability = {
  delivery: VoiceDelivery
  /** Short card blurb; null for plain local free engines. */
  freeTierNote: string | null
  /** Outbound try / gallery URL. */
  tryUrl: string | null
}

const BY_ENGINE: Record<string, VoiceAffordability> = {
  kokoro: {
    delivery: "local",
    freeTierNote: "Local · $0 after install (disk / GPU only)",
    tryUrl: null,
  },
  qwen3: {
    delivery: "local",
    freeTierNote: "Local · $0 after install (GPU recommended)",
    tryUrl: null,
  },
  "qwen3-aligner": {
    delivery: "local",
    freeTierNote: "Local aligner · optional for word timelines",
    tryUrl: null,
  },
  piper: {
    delivery: "local",
    freeTierNote: "Local · $0 after install (CPU-friendly)",
    tryUrl: "https://rhasspy.github.io/piper-samples/",
  },
  chatterbox: {
    delivery: "local",
    freeTierNote:
      "Local · cloning model · default voice only until cloning screen ships",
    tryUrl: "https://github.com/resemble-ai/chatterbox",
  },
  xtts: {
    delivery: "nc",
    freeTierNote:
      "Local · Coqui CPML non-commercial · not free for commercial product use",
    tryUrl: "https://huggingface.co/spaces/coqui/xtts",
  },
  azure: {
    delivery: "cloud",
    freeTierNote:
      "Azure F0 · 0.5M neural chars/month · ~20 req/60s · account required to process",
    tryUrl: "https://speech.microsoft.com/portal/voicegallery",
  },
  google: {
    delivery: "cloud",
    freeTierNote:
      "Google · Standard ~4M / WaveNet+Neural2 ~1M chars/month free · billing on · account to process",
    tryUrl: "https://cloud.google.com/text-to-speech",
  },
  polly: {
    delivery: "cloud",
    freeTierNote:
      "Polly · Standard 5M/mo free · Neural 1M/mo first 12 months · account to process",
    tryUrl: "https://aws.amazon.com/polly/",
  },
}

const BY_MODEL_ID: Record<string, VoiceAffordability> = {
  "kokoro-82m": BY_ENGINE.kokoro,
  "qwen3-tts-0.6b": BY_ENGINE.qwen3,
  "qwen3-forcedaligner-0.6b": BY_ENGINE["qwen3-aligner"],
  piper: BY_ENGINE.piper,
  chatterbox: BY_ENGINE.chatterbox,
  "xtts-v2": BY_ENGINE.xtts,
  "azure-neural-de": BY_ENGINE.azure,
  "google-tts-de": BY_ENGINE.google,
  "polly-de": BY_ENGINE.polly,
}

export function affordabilityForVoice(options: {
  modelId: string
  engine: string
}): VoiceAffordability {
  return (
    BY_MODEL_ID[options.modelId] ??
    BY_ENGINE[options.engine] ?? {
      delivery: "local",
      freeTierNote: null,
      tryUrl: null,
    }
  )
}

export const DELIVERY_LABELS: Record<VoiceDelivery, string> = {
  local: "Local",
  cloud: "Cloud",
  nc: "Non-commercial",
}

export const DELIVERY_FILTER_OPTIONS: VoiceDelivery[] = ["local", "cloud", "nc"]
