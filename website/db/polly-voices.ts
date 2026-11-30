/** Amazon Polly — German Standard + Neural (cloud). */

export const POLLY_MODEL_ID = "polly-de"

export const POLLY_MODEL = {
  id: POLLY_MODEL_ID,
  name: "Amazon Polly (German)",
  engine: "polly",
  sizeBytes: 0,
  hardwareRequirements:
    "Cloud API · BYO AWS keys. Free: Standard 5M/mo; Neural 1M/mo first 12 months.",
  downloadSource: "https://aws.amazon.com/polly/",
} as const

export const POLLY_GERMAN_SAMPLE_PHRASE =
  "Vielleicht war das der Unterschied zwischen einem Jugendlichen und einem Mann. Er ließ auf dieser Suche auch viele kostbare Dinge zurück … Dinge, von denen er sich nicht trennen wollte."

export type PollySpeaker = {
  engineVoiceId: string
  name: string
  language: string
  gender: "Female" | "Male"
  tier: "Standard" | "Neural"
}

export const POLLY_SPEAKERS: readonly PollySpeaker[] = [
  { engineVoiceId: "Marlene", name: "Marlene", language: "German", gender: "Female", tier: "Standard" },
  { engineVoiceId: "Hans", name: "Hans", language: "German", gender: "Male", tier: "Standard" },
  { engineVoiceId: "Vicki", name: "Vicki", language: "German", gender: "Female", tier: "Neural" },
  { engineVoiceId: "Daniel", name: "Daniel", language: "German", gender: "Male", tier: "Neural" },
] as const

export function pollyProcessedSampleKey(engineVoiceId: string): string {
  return `voices/${POLLY_MODEL_ID}/${engineVoiceId}/processed.mp3`
}
