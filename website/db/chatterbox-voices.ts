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

export const CHATTERBOX_SAMPLE_PHRASE_BY_LANG: Record<string, string> = {
  de: "Vielleicht war das der Unterschied zwischen einem Jugendlichen und einem Mann. Er ließ auf dieser Suche auch viele kostbare Dinge zurück … Dinge, von denen er sich nicht trennen wollte.",
  en: "Maybe that was the difference between a youth and a man. He was leaving many precious things behind in this pursuit, as well... things he was not willing to part with.",
}

export type ChatterboxSpeaker = {
  engineVoiceId: string
  name: string
  language: string
  gender: "Female" | "Male"
}

export const CHATTERBOX_SPEAKERS: readonly ChatterboxSpeaker[] = [
  {
    engineVoiceId: "de_default",
    name: "Chatterbox German",
    language: "German",
    gender: "Female",
  },
  {
    engineVoiceId: "en_default",
    name: "Chatterbox English",
    language: "American English",
    gender: "Female",
  },
] as const

export function chatterboxProcessedSampleKey(engineVoiceId: string): string {
  return `voices/${CHATTERBOX_MODEL_ID}/${engineVoiceId}/processed.mp3`
}

export function phraseForChatterboxVoice(engineVoiceId: string): string {
  const lang = engineVoiceId.startsWith("de") ? "de" : "en"
  return CHATTERBOX_SAMPLE_PHRASE_BY_LANG[lang]!
}
