/** Azure Neural TTS — German / AT / CH catalog (cloud, browse samples + BYO keys). */

export const AZURE_MODEL_ID = "azure-neural-de"

export const AZURE_MODEL = {
  id: AZURE_MODEL_ID,
  name: "Azure Neural (German)",
  engine: "azure",
  sizeBytes: 0,
  hardwareRequirements:
    "Cloud API · configure Azure Speech key on the helper (BYO). F0: 0.5M neural chars/month.",
  downloadSource: "https://speech.microsoft.com/portal/voicegallery",
} as const

export const AZURE_GERMAN_SAMPLE_PHRASE =
  "Vielleicht war das der Unterschied zwischen einem Jugendlichen und einem Mann. Er ließ auf dieser Suche auch viele kostbare Dinge zurück … Dinge, von denen er sich nicht trennen wollte."

export type AzureSpeaker = {
  engineVoiceId: string
  name: string
  language: string
  gender: "Female" | "Male"
}

export const AZURE_SPEAKERS: readonly AzureSpeaker[] = [
  { engineVoiceId: "de-DE-KatjaNeural", name: "Katja", language: "German", gender: "Female" },
  { engineVoiceId: "de-DE-ConradNeural", name: "Conrad", language: "German", gender: "Male" },
  { engineVoiceId: "de-DE-AmalaNeural", name: "Amala", language: "German", gender: "Female" },
  { engineVoiceId: "de-DE-BerndNeural", name: "Bernd", language: "German", gender: "Male" },
  { engineVoiceId: "de-DE-ChristophNeural", name: "Christoph", language: "German", gender: "Male" },
  { engineVoiceId: "de-DE-ElkeNeural", name: "Elke", language: "German", gender: "Female" },
  { engineVoiceId: "de-DE-GiselaNeural", name: "Gisela", language: "German", gender: "Female" },
  { engineVoiceId: "de-DE-KasperNeural", name: "Kasper", language: "German", gender: "Male" },
  { engineVoiceId: "de-DE-KillianNeural", name: "Killian", language: "German", gender: "Male" },
  { engineVoiceId: "de-DE-KlarissaNeural", name: "Klarissa", language: "German", gender: "Female" },
  { engineVoiceId: "de-DE-KlausNeural", name: "Klaus", language: "German", gender: "Male" },
  { engineVoiceId: "de-DE-LouisaNeural", name: "Louisa", language: "German", gender: "Female" },
  { engineVoiceId: "de-DE-MajaNeural", name: "Maja", language: "German", gender: "Female" },
  { engineVoiceId: "de-DE-RalfNeural", name: "Ralf", language: "German", gender: "Male" },
  { engineVoiceId: "de-DE-TanjaNeural", name: "Tanja", language: "German", gender: "Female" },
  { engineVoiceId: "de-AT-IngridNeural", name: "Ingrid (AT)", language: "German", gender: "Female" },
  { engineVoiceId: "de-AT-JonasNeural", name: "Jonas (AT)", language: "German", gender: "Male" },
  { engineVoiceId: "de-CH-LeniNeural", name: "Leni (CH)", language: "German", gender: "Female" },
  { engineVoiceId: "de-CH-JanNeural", name: "Jan (CH)", language: "German", gender: "Male" },
] as const

export function azureProcessedSampleKey(engineVoiceId: string): string {
  return `voices/${AZURE_MODEL_ID}/${engineVoiceId}/processed.mp3`
}
