import type { ApiAdapterConfig, ScrapeAdapterConfig, SourceLanguage } from "./types"

/** Novel Archive JSON paths (relative to baseUrl). */
export const ARCHIVE_API_PATHS: Omit<ApiAdapterConfig, "family" | "baseUrl"> = {
  searchPath: "api/novels?search={query}&page={page}",
  novelPath: "api/novels/{id}",
  chapterPath: "api/novels/{id}/chapters/{n}",
}

/** Novel Phoenix / NovelFire scrape paths. */
export const PHOENIX_SCRAPE_PATHS: Omit<
  ScrapeAdapterConfig,
  "family" | "baseUrl"
> = {
  searchPath: "search?keyword={query}&page={page}",
  novelPathPattern: "novel/{slug}",
  chapterPathPattern: "novel/{slug}/chapter-{n}",
  chaptersAjaxPath: "ajax/listChapterDataAjax",
}

export const LANG_EN: SourceLanguage = {
  code: "en",
  label: "English",
  filterValue: "4",
  origin: "catalog",
}

export const LANG_ZH: SourceLanguage = {
  code: "zh",
  label: "Chinese",
  filterValue: "1",
  origin: "catalog",
}

export const LANG_JA: SourceLanguage = {
  code: "ja",
  label: "Japanese",
  filterValue: "3",
  origin: "catalog",
}

/** Phoenix-style language filter set. */
export const PHOENIX_LANGUAGES: SourceLanguage[] = [LANG_EN, LANG_ZH, LANG_JA]

/** Archive catalog is English-first. */
export const ARCHIVE_LANGUAGES: SourceLanguage[] = [
  { code: "en", label: "English", origin: "catalog" },
]

export function normalizeBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "")
  if (!trimmed) return ""
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

export function hostsFromBaseUrl(baseUrl: string): string[] {
  try {
    const host = new URL(normalizeBaseUrl(baseUrl)).hostname.toLowerCase()
    const bare = host.replace(/^www\./, "")
    return bare === host ? [host] : [host, bare]
  } catch {
    return []
  }
}
