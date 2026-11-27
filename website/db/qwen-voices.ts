/** Qwen3-TTS-12Hz-0.6B-CustomVoice speakers × languages. */

export const QWEN_TTS_MODEL_ID = "qwen3-tts-0.6b"
export const QWEN_ALIGNER_MODEL_ID = "qwen3-forcedaligner-0.6b"

export const QWEN_MODEL = {
  id: QWEN_TTS_MODEL_ID,
  name: "Qwen3 TTS 0.6B",
  engine: "qwen3",
  sizeBytes: 1_500_000_000,
  hardwareRequirements:
    "GPU strongly recommended (CUDA or ROCm). CPU works but is slow.",
  downloadSource: "https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice",
} as const

export const QWEN_ALIGNER_MODEL = {
  id: QWEN_ALIGNER_MODEL_ID,
  name: "Qwen3 ForcedAligner 0.6B",
  engine: "qwen3-aligner",
  sizeBytes: 1_900_000_000,
  hardwareRequirements:
    "Optional. Enables word-level timelines for Qwen3 TTS. GPU recommended.",
  downloadSource: "https://huggingface.co/Qwen/Qwen3-ForcedAligner-0.6B",
} as const

export type QwenSpeakerDef = {
  speaker: string
  gender: "Female" | "Male"
}

/** Official CustomVoice speakers. */
export const QWEN_SPEAKER_DEFS: readonly QwenSpeakerDef[] = [
  { speaker: "Vivian", gender: "Female" },
  { speaker: "Serena", gender: "Female" },
  { speaker: "Uncle_Fu", gender: "Male" },
  { speaker: "Dylan", gender: "Male" },
  { speaker: "Eric", gender: "Male" },
  { speaker: "Ryan", gender: "Male" },
  { speaker: "Aiden", gender: "Male" },
  { speaker: "Ono_Anna", gender: "Female" },
  { speaker: "Sohee", gender: "Female" },
] as const

/** lang code → Kitchen language tag + Qwen API language name. */
export const QWEN_LANGUAGES: readonly {
  code: string
  tag: string
  apiLanguage: string
}[] = [
  { code: "zh", tag: "Mandarin Chinese", apiLanguage: "Chinese" },
  { code: "en", tag: "American English", apiLanguage: "English" },
  { code: "ja", tag: "Japanese", apiLanguage: "Japanese" },
  { code: "ko", tag: "Korean", apiLanguage: "Korean" },
  { code: "de", tag: "German", apiLanguage: "German" },
  { code: "fr", tag: "French", apiLanguage: "French" },
  { code: "ru", tag: "Russian", apiLanguage: "Russian" },
  { code: "pt", tag: "Brazilian Portuguese", apiLanguage: "Portuguese" },
  { code: "es", tag: "Spanish", apiLanguage: "Spanish" },
  { code: "it", tag: "Italian", apiLanguage: "Italian" },
] as const

/** Sample phrase by lang code (German required this pass; others for later). */
export const QWEN_SAMPLE_PHRASE_BY_CODE: Record<string, string> = {
  de: "Vielleicht war das der Unterschied zwischen einem Jugendlichen und einem Mann. Er ließ auf dieser Suche auch viele kostbare Dinge zurück … Dinge, von denen er sich nicht trennen wollte.",
  en: "Maybe that was the difference between a youth and a man. He was leaving many precious things behind in this pursuit, as well... things he was not willing to part with.",
  zh: "或许，那就是少年与男人之间的差别。在这场追求中，他也正把许多珍贵的东西留在身后……那些他并不愿割舍的东西。",
  ja: "もしかすると、それが若者と大人の違いだったのかもしれない。この追求の中で、彼は多くの大切なものを後ろに残していくことになった……手放したくないものまでも。",
  ko: "어쩌면 그것이 청년과 어른의 차이였을지도 모른다. 이 추구 속에서 그는 많은 소중한 것들을 뒤로 남기고 있었다… 놓고 싶지 않은 것들까지도.",
  fr: "Peut-être que c'était là la différence entre un jeune et un homme. Il laissait derrière lui bien des choses précieuses dans cette quête aussi... des choses dont il n'était pas prêt à se séparer.",
  ru: "Возможно, в этом и была разница между юношей и мужчиной. В этом стремлении он оставлял позади много дорогого… то, с чем не хотел расставаться.",
  pt: "Talvez aquela fosse a diferença entre um jovem e um homem. Ele estava deixando para trás muitas coisas preciosas nessa busca também... coisas das quais não estava disposto a se despedir.",
  es: "Tal vez esa era la diferencia entre un joven y un hombre. Dejaba atrás muchas cosas preciosas en esta búsqueda también... cosas de las que no estaba dispuesto a desprenderse.",
  it: "Forse quella era la differenza tra un giovane e un uomo. Lasciava dietro di sé molte cose preziose in questo inseguimento, anche... cose da cui non era disposto a separarsi.",
}

export type QwenSpeaker = {
  engineVoiceId: string
  name: string
  language: string
  gender: "Female" | "Male"
  langCode: string
  speaker: string
}

export function qwenEngineVoiceId(langCode: string, speaker: string): string {
  return `${langCode}_${speaker}`
}

export function phraseForQwenVoice(engineVoiceId: string): string {
  const code = engineVoiceId.split("_")[0] ?? ""
  const phrase = QWEN_SAMPLE_PHRASE_BY_CODE[code]
  if (!phrase) {
    throw new Error(`no sample phrase for Qwen voice: ${engineVoiceId}`)
  }
  return phrase
}

export function qwenProcessedSampleKey(engineVoiceId: string): string {
  return `voices/${QWEN_TTS_MODEL_ID}/${engineVoiceId}/processed.mp3`
}

function buildSpeakers(): QwenSpeaker[] {
  const out: QwenSpeaker[] = []
  for (const lang of QWEN_LANGUAGES) {
    for (const def of QWEN_SPEAKER_DEFS) {
      const engineVoiceId = qwenEngineVoiceId(lang.code, def.speaker)
      out.push({
        engineVoiceId,
        name: `${def.speaker.replaceAll("_", " ")} (${lang.tag})`,
        language: lang.tag,
        gender: def.gender,
        langCode: lang.code,
        speaker: def.speaker,
      })
    }
  }
  return out
}

export const QWEN_SPEAKERS: QwenSpeaker[] = buildSpeakers()
