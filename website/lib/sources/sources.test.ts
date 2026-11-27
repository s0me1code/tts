import { describe, expect, it } from "vitest"

import {
  createUserSource,
  makeLanguage,
  updateUserSource,
} from "./create"
import {
  ARCHIVE_API_PATHS,
  ARCHIVE_LANGUAGES,
  LANG_EN,
  LANG_JA,
  LANG_ZH,
  PHOENIX_SCRAPE_PATHS,
} from "./defaults"
import { BUILTIN_SOURCES } from "./presets"
import { expandChapterRange } from "./paths"
import {
  bumpSavedPickChapter,
  createSavedPick,
  listSavedPicksWithSites,
  picksForSource,
} from "./picks"
import {
  isBuiltinOverridden,
  listSources,
  matchSourceForUrl,
  mergeSources,
} from "./registry"

describe("BUILTIN_SOURCES", () => {
  it("ships Archive (api) and Phoenix (scrape) as range-capable presets", () => {
    const archive = BUILTIN_SOURCES.find((s) => s.id === "novel-archive")
    const phoenix = BUILTIN_SOURCES.find((s) => s.id === "novel-phoenix")
    expect(archive?.adapter.family).toBe("api")
    expect(archive?.supportsChapterRange).toBe(true)
    expect(phoenix?.adapter.family).toBe("scrape")
    expect(phoenix?.languages.map((l) => l.code).sort()).toEqual([
      "en",
      "ja",
      "zh",
    ])
  })

  it("does not include Royal Road or Gutenberg", () => {
    const ids = BUILTIN_SOURCES.map((s) => s.id)
    expect(ids).not.toContain("royal-road")
    expect(ids).not.toContain("project-gutenberg")
  })
})

describe("makeLanguage", () => {
  it("derives a code from the label when omitted", () => {
    expect(makeLanguage({ label: "Korean" })).toEqual({
      code: "korean",
      label: "Korean",
    })
  })

  it("keeps an optional filter value", () => {
    expect(
      makeLanguage({ label: "Chinese", code: "zh", filterValue: "1" })
    ).toEqual({ code: "zh", label: "Chinese", filterValue: "1" })
  })
})

describe("createUserSource / updateUserSource", () => {
  it("builds an Archive-shaped API source with defaults", () => {
    const source = createUserSource({
      name: "Clone Archive",
      family: "api",
      baseUrl: "https://example-archive.test",
      languages: ARCHIVE_LANGUAGES,
    })
    expect(source.builtin).toBe(false)
    expect(source.adapter.family).toBe("api")
    if (source.adapter.family !== "api") throw new Error("expected api")
    expect(source.adapter.searchPath).toBe(ARCHIVE_API_PATHS.searchPath)
    expect(source.adapter.chapterPath).toBe(ARCHIVE_API_PATHS.chapterPath)
  })

  it("builds a Phoenix-shaped scrape source with language filters", () => {
    const source = createUserSource({
      name: "Clone Phoenix",
      family: "scrape",
      baseUrl: "example-phoenix.test",
      languages: [LANG_EN, LANG_ZH, LANG_JA],
    })
    expect(source.adapter.family).toBe("scrape")
    if (source.adapter.family !== "scrape") throw new Error("expected scrape")
    expect(source.adapter.baseUrl).toBe("https://example-phoenix.test")
    expect(source.adapter.chaptersAjaxPath).toBe(
      PHOENIX_SCRAPE_PATHS.chaptersAjaxPath
    )
    expect(source.languages).toHaveLength(3)
  })

  it("updates an existing source while keeping id and builtin flag", () => {
    const archive = BUILTIN_SOURCES.find((s) => s.id === "novel-archive")
    if (!archive) throw new Error("missing archive")
    const updated = updateUserSource(archive, {
      name: "Novel Archive",
      family: "api",
      baseUrl: "https://novelarchive.st",
      languages: [LANG_EN, makeLanguage({ label: "Korean", code: "ko" })],
    })
    expect(updated.id).toBe("novel-archive")
    expect(updated.builtin).toBe(true)
    expect(updated.languages.map((l) => l.code)).toEqual(["en", "ko"])
    if (updated.adapter.family !== "api") throw new Error("expected api")
    expect(updated.adapter.baseUrl).toBe("https://novelarchive.st")
  })
})

describe("mergeSources overrides", () => {
  it("lets a user override replace a builtin by id", () => {
    const archive = BUILTIN_SOURCES.find((s) => s.id === "novel-archive")
    if (!archive) throw new Error("missing archive")
    const override = {
      ...archive,
      languages: [LANG_EN, LANG_ZH],
    }
    const merged = mergeSources(BUILTIN_SOURCES, [override])
    const found = merged.find((s) => s.id === "novel-archive")
    expect(found?.languages).toHaveLength(2)
    expect(isBuiltinOverridden("novel-archive", [override])).toBe(true)
  })
})

describe("expandChapterRange batch (api + scrape)", () => {
  it("expands API chapters x..y", () => {
    const archive = BUILTIN_SOURCES.find((s) => s.id === "novel-archive")
    if (!archive) throw new Error("missing archive")
    const items = expandChapterRange(archive, {
      novelKey: "abc123",
      from: 2,
      to: 4,
    })
    expect(items.map((i) => i.chapter)).toEqual([2, 3, 4])
    expect(items[0]?.url).toBe(
      "https://novelarchive.st/api/novels/abc123/chapters/2"
    )
  })

  it("expands scrape chapters x..y the same way", () => {
    const phoenix = BUILTIN_SOURCES.find((s) => s.id === "novel-phoenix")
    if (!phoenix) throw new Error("missing phoenix")
    expect(phoenix.supportsChapterRange).toBe(true)
    const items = expandChapterRange(phoenix, {
      novelKey: "shadow-slave",
      from: 1,
      to: 3,
    })
    expect(items).toEqual([
      {
        chapter: 1,
        url: "https://novelphoenix.com/novel/shadow-slave/chapter-1",
      },
      {
        chapter: 2,
        url: "https://novelphoenix.com/novel/shadow-slave/chapter-2",
      },
      {
        chapter: 3,
        url: "https://novelphoenix.com/novel/shadow-slave/chapter-3",
      },
    ])
  })
})

describe("matchSourceForUrl", () => {
  const sources = listSources([])

  it("matches Novel Phoenix chapter URLs", () => {
    const source = matchSourceForUrl(
      "https://novelphoenix.com/novel/shadow-slave/chapter-1",
      sources
    )
    expect(source?.id).toBe("novel-phoenix")
  })

  it("matches Novel Archive host", () => {
    const source = matchSourceForUrl(
      "https://novelarchive.st/reader?novel=abc&chapter=1",
      sources
    )
    expect(source?.id).toBe("novel-archive")
  })
})

describe("SavedPick", () => {
  it("creates a pick under a site source", () => {
    const pick = createSavedPick({
      sourceId: "novel-phoenix",
      title: "Shadow Slave",
      novelKey: "shadow-slave",
      languageCode: "zh",
    })
    expect(pick.sourceId).toBe("novel-phoenix")
    expect(pick.novelKey).toBe("shadow-slave")
    expect(pick.languageCode).toBe("zh")
    expect(pick.lastChapter).toBe(0)
    expect(pick.id.startsWith("pick-")).toBe(true)
  })

  it("bumps lastChapter only forward", () => {
    const pick = createSavedPick({
      sourceId: "novel-archive",
      title: "Test",
      novelKey: "1",
      lastChapter: 10,
    })
    expect(bumpSavedPickChapter(pick, 5).lastChapter).toBe(10)
    expect(bumpSavedPickChapter(pick, 12).lastChapter).toBe(12)
  })

  it("lists picks with parent site names for Kitchen From", () => {
    const sources = listSources([])
    const pick = createSavedPick({
      sourceId: "novel-phoenix",
      title: "Shadow Slave",
      novelKey: "shadow-slave",
      lastChapter: 100,
    })
    const listed = listSavedPicksWithSites([pick], sources)
    expect(listed).toHaveLength(1)
    expect(listed[0]?.siteName).toBe("Novel Phoenix")
    expect(picksForSource([pick], "novel-phoenix")).toHaveLength(1)
    expect(picksForSource([pick], "novel-archive")).toHaveLength(0)
  })
})
