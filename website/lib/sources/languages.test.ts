import { describe, expect, it } from "vitest"

import { BUILTIN_SOURCES } from "./presets"
import {
  defaultLanguageCode,
  defaultOtherLanguage,
  languageFilterValue,
  languageOrigin,
  languageOriginForCode,
  mergeDiscoveredLanguages,
  selectableLanguages,
  sourceSupportsLanguagePicker,
} from "./languages"
import type { ContentSource, SourceLanguage } from "./types"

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

  it("treats missing origin as catalog", () => {
    expect(languageOrigin({ code: "en", label: "English" })).toBe("catalog")
    expect(languageOrigin({ code: "de", label: "German", origin: "langselector" })).toBe(
      "langselector"
    )
  })

  it("resolves origin by code on a source", () => {
    const source = {
      ...phoenix,
      languages: [
        ...phoenix.languages,
        { code: "de", label: "German", origin: "langselector" as const },
      ],
    } satisfies ContentSource
    expect(languageOriginForCode(source, "zh")).toBe("catalog")
    expect(languageOriginForCode(source, "de")).toBe("langselector")
  })
})

describe("mergeDiscoveredLanguages", () => {
  const current: SourceLanguage[] = [
    { code: "en", label: "English", filterValue: "4" },
    { code: "zh", label: "Chinese", filterValue: "1" },
    { code: "ja", label: "Japanese", filterValue: "3" },
  ]

  const discovered = [
    { code: "en", label: "English" },
    { code: "zh", label: "Chinese (Simplified)" },
    { code: "de", label: "German" },
    { code: "af", label: "Afrikaans" },
  ]

  it("adds selected langs without clobbering filterValue", () => {
    const next = mergeDiscoveredLanguages(
      current,
      discovered,
      new Set(["zh", "de", "af"])
    )
    expect(next.find((l) => l.code === "zh")).toEqual({
      code: "zh",
      label: "Chinese",
      filterValue: "1",
    })
    expect(next.map((l) => l.code)).toEqual(["en", "zh", "ja", "de", "af"])
    expect(next.find((l) => l.code === "de")).toEqual({
      code: "de",
      label: "German",
      origin: "langselector",
    })
  })

  it("returns a copy when nothing is selected", () => {
    const next = mergeDiscoveredLanguages(current, discovered, [])
    expect(next).toEqual(current)
    expect(next).not.toBe(current)
  })
})
