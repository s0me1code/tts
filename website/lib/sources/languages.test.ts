import { describe, expect, it } from "vitest"

import { BUILTIN_SOURCES } from "./presets"
import {
  defaultLanguageCode,
  defaultOtherLanguage,
  languageFilterValue,
  selectableLanguages,
  sourceSupportsLanguagePicker,
} from "./languages"

describe("source languages", () => {
  const phoenix = BUILTIN_SOURCES.find((s) => s.id === "novel-phoenix")!
  const archive = BUILTIN_SOURCES.find((s) => s.id === "novel-archive")!

  it("Phoenix supports a language picker", () => {
    expect(sourceSupportsLanguagePicker(phoenix)).toBe(true)
    expect(selectableLanguages(phoenix).map((l) => l.code)).toEqual([
      "en",
      "zh",
      "ja",
    ])
  })

  it("Archive does not show a multi-lang picker", () => {
    expect(sourceSupportsLanguagePicker(archive)).toBe(false)
    expect(defaultLanguageCode(archive)).toBe("en")
  })

  it("picks another language for dual default", () => {
    expect(defaultOtherLanguage(phoenix, "en")?.code).toBe("zh")
    expect(defaultOtherLanguage(phoenix, "zh")?.code).toBe("en")
  })

  it("resolves Phoenix country filter values", () => {
    expect(languageFilterValue(phoenix, "en")).toBe("4")
    expect(languageFilterValue(phoenix, "zh")).toBe("1")
  })
})
