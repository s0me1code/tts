import { describe, expect, it } from "vitest"

import {
  GOOGLE_TRANSLATE_LANGUAGE_OPTIONS,
  PASTE_LANGUAGE_OPTIONS,
  keepOrDefaultSecondaryLanguageCode,
  mergeSourceAndTranslateLanguages,
  translateTargetForLanguageCode,
  voiceMatchesSourceLanguage,
  voiceTagsForSourceLanguage,
} from "./kitchen-voice-language"

describe("kitchen voice language", () => {
  it("maps en to both English voice tags", () => {
    expect(voiceTagsForSourceLanguage("en")).toEqual([
      "American English",
      "British English",
    ])
  })

  it("maps zh and ja", () => {
    expect(voiceTagsForSourceLanguage("zh")).toEqual(["Mandarin Chinese"])
    expect(voiceTagsForSourceLanguage("ja")).toEqual(["Japanese"])
  })

  it("does not filter paste / any / missing", () => {
    expect(voiceTagsForSourceLanguage(null)).toBeNull()
    expect(voiceTagsForSourceLanguage("any")).toBeNull()
    expect(voiceMatchesSourceLanguage("Spanish", null)).toBe(true)
  })

  it("rejects mismatched voice tags", () => {
    expect(voiceMatchesSourceLanguage("Spanish", "en")).toBe(false)
    expect(voiceMatchesSourceLanguage("American English", "en")).toBe(true)
    expect(voiceMatchesSourceLanguage("Mandarin Chinese", "zh")).toBe(true)
  })

  it("maps kitchen codes to translate targets", () => {
    expect(translateTargetForLanguageCode("zh")).toBe("zh-CN")
    expect(translateTargetForLanguageCode("ja")).toBe("ja")
    expect(translateTargetForLanguageCode("de")).toBe("de")
    expect(translateTargetForLanguageCode("ko")).toBe("ko")
    expect(PASTE_LANGUAGE_OPTIONS.some((l) => l.code === "en")).toBe(true)
  })

  it("lists Google translate languages including German", () => {
    expect(GOOGLE_TRANSLATE_LANGUAGE_OPTIONS.some((l) => l.code === "de")).toBe(
      true
    )
    expect(voiceTagsForSourceLanguage("de")).toEqual(["German"])
    expect(voiceMatchesSourceLanguage("German", "de")).toBe(true)
  })

  it("merges source langs with Google translate options without clobbering catalog", () => {
    const merged = mergeSourceAndTranslateLanguages([
      { code: "en", label: "English", filterValue: "4", origin: "catalog" },
      { code: "zh", label: "Chinese", filterValue: "1", origin: "catalog" },
    ])
    expect(merged.find((l) => l.code === "en")?.origin).toBe("catalog")
    expect(merged.find((l) => l.code === "de")?.origin).toBe("langselector")
    expect(merged.some((l) => l.code === "fr")).toBe(true)
  })

  it("keeps a valid L2 instead of resetting to the default other language", () => {
    expect(
      keepOrDefaultSecondaryLanguageCode({
        current: "de",
        primaryCode: "en",
        googleTranslate: true,
      })
    ).toBe("de")
    expect(
      keepOrDefaultSecondaryLanguageCode({
        current: null,
        primaryCode: "en",
        googleTranslate: true,
      })
    ).toBe("zh")
    expect(
      keepOrDefaultSecondaryLanguageCode({
        current: "en",
        primaryCode: "en",
        googleTranslate: true,
      })
    ).toBe("zh")
    const siteLanguages = [
      { code: "en", label: "English", origin: "catalog" as const },
      { code: "de", label: "German", origin: "langselector" as const },
    ]
    expect(
      keepOrDefaultSecondaryLanguageCode({
        current: null,
        primaryCode: "en",
        googleTranslate: false,
        siteLanguages,
      })
    ).toBe("de")
  })
})
