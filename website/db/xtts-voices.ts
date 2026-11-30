/** Coqui XTTS-v2 — curated reference speakers (CPML non-commercial). */

export const XTTS_MODEL_ID = "xtts-v2"

export const XTTS_MODEL = {
  id: XTTS_MODEL_ID,
  name: "Coqui XTTS v2",
  engine: "xtts",
  sizeBytes: 1_800_000_000,
  hardwareRequirements:
    "GPU recommended. Non-commercial Coqui CPML license — personal / research only.",
  downloadSource: "https://huggingface.co/coqui/XTTS-v2",
} as const

export const XTTS_SAMPLE_PHRASE_BY_LANG: Record<string, string> = {
  de: "Vielleicht war das der Unterschied zwischen einem Jugendlichen und einem Mann. Er ließ auf dieser Suche auch viele kostbare Dinge zurück … Dinge, von denen er sich nicht trennen wollte.",
  en: "Maybe that was the difference between a youth and a man. He was leaving many precious things behind in this pursuit, as well... things he was not willing to part with.",
}

export type XttsSpeaker = {
  engineVoiceId: string
  name: string
  language: string
  gender: "Female" | "Male"
}

export const XTTS_SPEAKERS: readonly XttsSpeaker[] = [
  {
    engineVoiceId: "xtts_de_female",
    name: "XTTS German Female",
    language: "German",
    gender: "Female",
  },
  {
    engineVoiceId: "xtts_de_male",
    name: "XTTS German Male",
    language: "German",
    gender: "Male",
  },
  {
    engineVoiceId: "xtts_en_female",
    name: "XTTS English Female",
    language: "American English",
    gender: "Female",
  },
  {
    engineVoiceId: "xtts_en_male",
    name: "XTTS English Male",
    language: "American English",
    gender: "Male",
  },
] as const

export function xttsProcessedSampleKey(engineVoiceId: string): string {
  return `voices/${XTTS_MODEL_ID}/${engineVoiceId}/processed.mp3`
}

export function phraseForXttsVoice(engineVoiceId: string): string {
  const lang = engineVoiceId.includes("_de_") ? "de" : "en"
  return XTTS_SAMPLE_PHRASE_BY_LANG[lang]!
}
