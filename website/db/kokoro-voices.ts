/** Official Kokoro-82M speakers from hexgrad/Kokoro-82M VOICES.md. */

export const KOKORO_MODEL_ID = "kokoro-82m"

/** Fixed phrase every Kokoro processed sample reads. */
export const KOKORO_SAMPLE_PHRASE =
  "Maybe that was the difference between a youth and a man. He was leaving many precious things behind in this pursuit, as well... things he was not willing to part with."

export function kokoroProcessedSampleKey(engineVoiceId: string): string {
  return `voices/${KOKORO_MODEL_ID}/${engineVoiceId}/processed.mp3`
}

export const KOKORO_MODEL = {
  id: KOKORO_MODEL_ID,
  name: "Kokoro 82M",
  engine: "kokoro",
  sizeBytes: 360_000_000,
  hardwareRequirements:
    "CPU works; GPU recommended (CUDA on Windows/Linux, or Apple Silicon).",
  downloadSource: "https://huggingface.co/hexgrad/Kokoro-82M",
} as const

export type KokoroSpeaker = {
  engineVoiceId: string
  name: string
  language: string
  gender: "Female" | "Male"
}

/** lang_code letter → Language tag (first char of engine voice id). */
const LANGUAGE_BY_PREFIX: Record<string, string> = {
  a: "American English",
  b: "British English",
  j: "Japanese",
  z: "Mandarin Chinese",
  e: "Spanish",
  f: "French",
  h: "Hindi",
  i: "Italian",
  p: "Brazilian Portuguese",
}

function speaker(engineVoiceId: string): KokoroSpeaker {
  const prefix = engineVoiceId[0]
  const genderMark = engineVoiceId[1]
  const language = LANGUAGE_BY_PREFIX[prefix ?? ""]
  if (!language) {
    throw new Error(`unknown Kokoro language prefix: ${engineVoiceId}`)
  }
  if (genderMark !== "f" && genderMark !== "m") {
    throw new Error(`unknown Kokoro gender mark: ${engineVoiceId}`)
  }
  const raw = engineVoiceId.slice(3)
  const name = raw.charAt(0).toUpperCase() + raw.slice(1)
  return {
    engineVoiceId,
    name,
    language,
    gender: genderMark === "f" ? "Female" : "Male",
  }
}

const ENGINE_VOICE_IDS = [
  "af_heart",
  "af_alloy",
  "af_aoede",
  "af_bella",
  "af_jessica",
  "af_kore",
  "af_nicole",
  "af_nova",
  "af_river",
  "af_sarah",
  "af_sky",
  "am_adam",
  "am_echo",
  "am_eric",
  "am_fenrir",
  "am_liam",
  "am_michael",
  "am_onyx",
  "am_puck",
  "am_santa",
  "bf_alice",
  "bf_emma",
  "bf_isabella",
  "bf_lily",
  "bm_daniel",
  "bm_fable",
  "bm_george",
  "bm_lewis",
  "jf_alpha",
  "jf_gongitsune",
  "jf_nezumi",
  "jf_tebukuro",
  "jm_kumo",
  "zf_xiaobei",
  "zf_xiaoni",
  "zf_xiaoxiao",
  "zf_xiaoyi",
  "zm_yunjian",
  "zm_yunxi",
  "zm_yunxia",
  "zm_yunyang",
  "ef_dora",
  "em_alex",
  "em_santa",
  "ff_siwis",
  "hf_alpha",
  "hf_beta",
  "hm_omega",
  "hm_psi",
  "if_sara",
  "im_nicola",
  "pf_dora",
  "pm_alex",
  "pm_santa",
] as const

export const KOKORO_SPEAKERS: KokoroSpeaker[] = ENGINE_VOICE_IDS.map(speaker)
