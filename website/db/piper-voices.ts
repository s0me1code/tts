/** Piper (OHF-Voice/piper1-gpl) German voices from rhasspy/piper-voices. */

export const PIPER_MODEL_ID = "piper"

export const PIPER_MODEL = {
  id: PIPER_MODEL_ID,
  name: "Piper",
  engine: "piper",
  sizeBytes: 120_000_000,
  hardwareRequirements:
    "CPU-friendly ONNX. GPU not required. Voices download with the Piper pack.",
  downloadSource: "https://huggingface.co/rhasspy/piper-voices",
} as const

/** Shared German sample phrase (same family as Qwen). */
export const PIPER_GERMAN_SAMPLE_PHRASE =
  "Vielleicht war das der Unterschied zwischen einem Jugendlichen und einem Mann. Er ließ auf dieser Suche auch viele kostbare Dinge zurück … Dinge, von denen er sich nicht trennen wollte."

export type PiperSpeaker = {
  engineVoiceId: string
  name: string
  language: string
  gender: "Female" | "Male"
  /** HF path under rhasspy/piper-voices (no leading slash). */
  hfPath: string
}

/**
 * Curated German voices. Prefer medium qualities with cleaner license chains
 * (see OHF-Voice piper1-gpl docs/COMMERCIAL_USE.md). Always re-check MODEL_CARD.
 */
export const PIPER_SPEAKERS: readonly PiperSpeaker[] = [
  {
    engineVoiceId: "de_DE-thorsten-medium",
    name: "Thorsten (medium)",
    language: "German",
    gender: "Male",
    hfPath: "de/de_DE/thorsten/medium",
  },
  {
    engineVoiceId: "de_DE-thorsten-high",
    name: "Thorsten (high)",
    language: "German",
    gender: "Male",
    hfPath: "de/de_DE/thorsten/high",
  },
  {
    engineVoiceId: "de_DE-thorsten_emotional-medium",
    name: "Thorsten Emotional (medium)",
    language: "German",
    gender: "Male",
    hfPath: "de/de_DE/thorsten_emotional/medium",
  },
  {
    engineVoiceId: "de_DE-kerstin-low",
    name: "Kerstin (low)",
    language: "German",
    gender: "Female",
    hfPath: "de/de_DE/kerstin/low",
  },
  {
    engineVoiceId: "de_DE-eva_k-x_low",
    name: "Eva K (x_low)",
    language: "German",
    gender: "Female",
    hfPath: "de/de_DE/eva_k/x_low",
  },
  {
    engineVoiceId: "de_DE-ramona-low",
    name: "Ramona (low)",
    language: "German",
    gender: "Female",
    hfPath: "de/de_DE/ramona/low",
  },
  {
    engineVoiceId: "de_DE-pavoque-low",
    name: "Pavoque (low)",
    language: "German",
    gender: "Male",
    hfPath: "de/de_DE/pavoque/low",
  },
  {
    engineVoiceId: "de_DE-karlsson-low",
    name: "Karlsson (low)",
    language: "German",
    gender: "Male",
    hfPath: "de/de_DE/karlsson/low",
  },
  {
    engineVoiceId: "de_DE-mls-medium",
    name: "MLS (medium)",
    language: "German",
    gender: "Male",
    hfPath: "de/de_DE/mls/medium",
  },
] as const

export function piperProcessedSampleKey(engineVoiceId: string): string {
  return `voices/${PIPER_MODEL_ID}/${engineVoiceId}/processed.mp3`
}

export function phraseForPiperVoice(_engineVoiceId: string): string {
  return PIPER_GERMAN_SAMPLE_PHRASE
}
