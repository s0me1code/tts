/** Google Cloud TTS — German Standard / WaveNet / Neural2 (cloud). */

export const GOOGLE_MODEL_ID = "google-tts-de"

export const GOOGLE_MODEL = {
  id: GOOGLE_MODEL_ID,
  name: "Google Cloud TTS (German)",
  engine: "google",
  sizeBytes: 0,
  hardwareRequirements:
    "Cloud API · BYO service account. Free: Standard ~4M / WaveNet+Neural2 ~1M chars/month.",
  downloadSource: "https://cloud.google.com/text-to-speech",
} as const

export const GOOGLE_GERMAN_SAMPLE_PHRASE =
  "Vielleicht war das der Unterschied zwischen einem Jugendlichen und einem Mann. Er ließ auf dieser Suche auch viele kostbare Dinge zurück … Dinge, von denen er sich nicht trennen wollte."

export type GoogleSpeaker = {
  engineVoiceId: string
  name: string
  language: string
  gender: "Female" | "Male"
  tier: "Standard" | "WaveNet" | "Neural2"
}

export const GOOGLE_SPEAKERS: readonly GoogleSpeaker[] = [
  { engineVoiceId: "de-DE-Standard-A", name: "Standard A", language: "German", gender: "Female", tier: "Standard" },
  { engineVoiceId: "de-DE-Standard-B", name: "Standard B", language: "German", gender: "Male", tier: "Standard" },
  { engineVoiceId: "de-DE-Standard-C", name: "Standard C", language: "German", gender: "Female", tier: "Standard" },
  { engineVoiceId: "de-DE-Standard-D", name: "Standard D", language: "German", gender: "Male", tier: "Standard" },
  { engineVoiceId: "de-DE-Standard-E", name: "Standard E", language: "German", gender: "Male", tier: "Standard" },
  { engineVoiceId: "de-DE-Standard-F", name: "Standard F", language: "German", gender: "Female", tier: "Standard" },
  { engineVoiceId: "de-DE-Wavenet-A", name: "WaveNet A", language: "German", gender: "Female", tier: "WaveNet" },
  { engineVoiceId: "de-DE-Wavenet-B", name: "WaveNet B", language: "German", gender: "Male", tier: "WaveNet" },
  { engineVoiceId: "de-DE-Wavenet-C", name: "WaveNet C", language: "German", gender: "Female", tier: "WaveNet" },
  { engineVoiceId: "de-DE-Wavenet-D", name: "WaveNet D", language: "German", gender: "Male", tier: "WaveNet" },
  { engineVoiceId: "de-DE-Wavenet-E", name: "WaveNet E", language: "German", gender: "Male", tier: "WaveNet" },
  { engineVoiceId: "de-DE-Wavenet-F", name: "WaveNet F", language: "German", gender: "Female", tier: "WaveNet" },
  { engineVoiceId: "de-DE-Neural2-A", name: "Neural2 A", language: "German", gender: "Female", tier: "Neural2" },
  { engineVoiceId: "de-DE-Neural2-B", name: "Neural2 B", language: "German", gender: "Male", tier: "Neural2" },
  { engineVoiceId: "de-DE-Neural2-C", name: "Neural2 C", language: "German", gender: "Female", tier: "Neural2" },
  { engineVoiceId: "de-DE-Neural2-D", name: "Neural2 D", language: "German", gender: "Male", tier: "Neural2" },
  { engineVoiceId: "de-DE-Neural2-F", name: "Neural2 F", language: "German", gender: "Female", tier: "Neural2" },
] as const

export function googleProcessedSampleKey(engineVoiceId: string): string {
  return `voices/${GOOGLE_MODEL_ID}/${engineVoiceId}/processed.mp3`
}
