/** Official Kokoro-82M speakers from hexgrad/Kokoro-82M VOICES.md. */

export const KOKORO_MODEL_ID = "kokoro-82m"

/** Sample phrase by Kokoro lang_code (first letter of engine voice id). */
export const KOKORO_SAMPLE_PHRASE_BY_PREFIX: Record<string, string> = {
  a: "Maybe that was the difference between a youth and a man. He was leaving many precious things behind in this pursuit, as well... things he was not willing to part with.",
  b: "Maybe that was the difference between a youth and a man. He was leaving many precious things behind in this pursuit, as well... things he was not willing to part with.",
  j: "もしかすると、それが若者と大人の違いだったのかもしれない。この追求の中で、彼は多くの大切なものを後ろに残していくことになった……手放したくないものまでも。",
  z: "或许，那就是少年与男人之间的差别。在这场追求中，他也正把许多珍贵的东西留在身后……那些他并不愿割舍的东西。",
  e: "Tal vez esa era la diferencia entre un joven y un hombre. Dejaba atrás muchas cosas preciosas en esta búsqueda también... cosas de las que no estaba dispuesto a desprenderse.",
  f: "Peut-être que c'était là la différence entre un jeune et un homme. Il laissait derrière lui bien des choses précieuses dans cette quête aussi... des choses dont il n'était pas prêt à se séparer.",
  h: "शायद यही एक जवान और एक मर्द के बीच का फर्क था। इस खोज में वह कई क़ीमती चीज़ें पीछे छोड़ रहा था… चीज़ें जिन्हें छोड़ने को वह तैयार नहीं था।",
  i: "Forse quella era la differenza tra un giovane e un uomo. Lasciava dietro di sé molte cose preziose in questo inseguimento, anche... cose da cui non era disposto a separarsi.",
  p: "Talvez aquela fosse a diferença entre um jovem e um homem. Ele estava deixando para trás muitas coisas preciosas nessa busca também... coisas das quais não estava disposto a se despedir.",
}

/** @deprecated Prefer KOKORO_SAMPLE_PHRASE_BY_PREFIX / phraseForKokoroVoice */
export const KOKORO_SAMPLE_PHRASE = KOKORO_SAMPLE_PHRASE_BY_PREFIX.a

export function phraseForKokoroVoice(engineVoiceId: string): string {
  const prefix = engineVoiceId[0] ?? ""
  const phrase = KOKORO_SAMPLE_PHRASE_BY_PREFIX[prefix]
  if (!phrase) {
    throw new Error(`no sample phrase for Kokoro prefix: ${engineVoiceId}`)
  }
  return phrase
}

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
