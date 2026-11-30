/** Chatterbox (Resemble AI) — curated speakers, no user cloning. */

export const CHATTERBOX_MODEL_ID = "chatterbox"

export const CHATTERBOX_MODEL = {
  id: CHATTERBOX_MODEL_ID,
  name: "Chatterbox",
  engine: "chatterbox",
  sizeBytes: 2_000_000_000,
  hardwareRequirements: "GPU strongly recommended. Local open weights.",
  downloadSource: "https://huggingface.co/ResembleAI/chatterbox",
} as const

/**
 * Placeholder catalog entries until the cloning screen ships.
 * No curated processed samples — Browse play stays empty on purpose.
 */
export type ChatterboxSpeaker = {
  engineVoiceId: string
  name: string
  language: string
  gender: "Female" | "Male"
}

export const CHATTERBOX_SPEAKERS: readonly ChatterboxSpeaker[] = [
  {
    engineVoiceId: "de_default",
    name: "Chatterbox German (default)",
    language: "German",
    gender: "Female",
  },
  {
    engineVoiceId: "en_default",
    name: "Chatterbox English (default)",
    language: "American English",
    gender: "Female",
  },
] as const
