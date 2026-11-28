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
 * Dual L2 languages when “Use Google Translate” is on.
 * Codes must stay in sync with helper `TRANSLATE_TARGETS`.
 */
export const GOOGLE_TRANSLATE_LANGUAGE_OPTIONS: SourceLanguage[] = [
  { code: "en", label: "English" },
  { code: "zh", label: "Chinese" },
  { code: "ja", label: "Japanese" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "hi", label: "Hindi" },
  { code: "it", label: "Italian" },
  { code: "pt", label: "Portuguese" },
  { code: "de", label: "German" },
  { code: "nl", label: "Dutch" },
  { code: "ko", label: "Korean" },
  { code: "ru", label: "Russian" },
]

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
 * Dual enable / pick changes must not clobber a user-chosen L2 (e.g. de → zh).
 */
export function keepOrDefaultSecondaryLanguageCode(options: {
  current: string | null
  primaryCode: string
  googleTranslate: boolean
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
  return pool.find((l) => l.code !== primaryCode)?.code ?? null
}
