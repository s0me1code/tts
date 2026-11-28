/**
 * Map content-source language codes (en, zh, …) to catalog voice language tags
 * (American English, Mandarin Chinese, …).
 */

import type { SourceLanguage } from "@/lib/sources/types"

/** Source BCP-ish code → voice tag names that may speak that content. */
const SOURCE_TO_VOICE_TAGS: Record<string, readonly string[]> = {
  en: ["American English", "British English"],
  zh: ["Mandarin Chinese"],
  ja: ["Japanese"],
  es: ["Spanish"],
  fr: ["French"],
  hi: ["Hindi"],
  it: ["Italian"],
  pt: ["Brazilian Portuguese"],
  de: ["German"],
  nl: ["Dutch"],
  ko: ["Korean"],
  ru: ["Russian"],
}

/** Paste-mode language choices (also used when a site has no languages list). */
export const PASTE_LANGUAGE_OPTIONS: SourceLanguage[] = [
  { code: "en", label: "English" },
  { code: "zh", label: "Chinese" },
  { code: "ja", label: "Japanese" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "hi", label: "Hindi" },
  { code: "it", label: "Italian" },
  { code: "pt", label: "Portuguese" },
]

/**
 * Always-available Google Translate targets for dual L2 (shown alongside source langs).
 * Codes must stay in sync with helper `TRANSLATE_TARGETS`. Tagged langselector so
 * Kitchen fetch uses scrape+translate without a separate mode switch.
 */
export const GOOGLE_TRANSLATE_LANGUAGE_OPTIONS: SourceLanguage[] = [
  { code: "en", label: "English", origin: "langselector" },
  { code: "zh", label: "Chinese", origin: "langselector" },
  { code: "ja", label: "Japanese", origin: "langselector" },
  { code: "es", label: "Spanish", origin: "langselector" },
  { code: "fr", label: "French", origin: "langselector" },
  { code: "hi", label: "Hindi", origin: "langselector" },
  { code: "it", label: "Italian", origin: "langselector" },
  { code: "pt", label: "Portuguese", origin: "langselector" },
  { code: "de", label: "German", origin: "langselector" },
  { code: "nl", label: "Dutch", origin: "langselector" },
  { code: "ko", label: "Korean", origin: "langselector" },
  { code: "ru", label: "Russian", origin: "langselector" },
]

/** Source catalog langs first; then Google translate options not already listed. */
export function mergeSourceAndTranslateLanguages(
  siteLanguages: SourceLanguage[] | null | undefined
): SourceLanguage[] {
  const site = siteLanguages?.filter((l) => l.code !== "any") ?? []
  const seen = new Set(site.map((l) => l.code))
  const out = [...site]
  for (const lang of GOOGLE_TRANSLATE_LANGUAGE_OPTIONS) {
    if (seen.has(lang.code)) continue
    seen.add(lang.code)
    out.push(lang)
  }
  return out.length > 0 ? out : [...GOOGLE_TRANSLATE_LANGUAGE_OPTIONS]
}

/** Kitchen → Google Translate target codes. */
export const TRANSLATE_TARGET_BY_CODE: Record<string, string> = {
  en: "en",
  zh: "zh-CN",
  ja: "ja",
  es: "es",
  fr: "fr",
  hi: "hi",
  it: "it",
  pt: "pt",
  de: "de",
  nl: "nl",
  ko: "ko",
  ru: "ru",
}

export function voiceTagsForSourceLanguage(
  languageCode: string | null | undefined
): readonly string[] | null {
  if (!languageCode || languageCode === "any") return null
  return SOURCE_TO_VOICE_TAGS[languageCode] ?? null
}

export function voiceMatchesSourceLanguage(
  voiceLanguageTag: string | null | undefined,
  languageCode: string | null | undefined
): boolean {
  const tags = voiceTagsForSourceLanguage(languageCode)
  if (tags == null) return true
  if (!voiceLanguageTag) return false
  return tags.includes(voiceLanguageTag)
}

export function translateTargetForLanguageCode(
  languageCode: string | null | undefined
): string | null {
  if (!languageCode) return null
  return TRANSLATE_TARGET_BY_CODE[languageCode] ?? null
}

/**
 * Keep the current L2 code when it is still valid and distinct from L1;
 * otherwise pick the first non-L1 option from the active pool.
 * When Google Translate is on, pool is the Google list; else site/paste langs.
 */
export function keepOrDefaultSecondaryLanguageCode(options: {
  current: string | null
  primaryCode: string
  googleTranslate?: boolean
  siteLanguages?: SourceLanguage[] | null
}): string | null {
  const { current, primaryCode, googleTranslate, siteLanguages } = options
  const pool = googleTranslate
    ? GOOGLE_TRANSLATE_LANGUAGE_OPTIONS
    : siteLanguages && siteLanguages.length > 0
      ? siteLanguages
      : PASTE_LANGUAGE_OPTIONS

  if (
    current &&
    current !== primaryCode &&
    pool.some((l) => l.code === current)
  ) {
    return current
  }
  if (!googleTranslate) {
    const translateFirst = pool.find(
      (l) => l.code !== primaryCode && l.origin === "langselector"
    )
    if (translateFirst) return translateFirst.code
  }
  return pool.find((l) => l.code !== primaryCode)?.code ?? null
}
