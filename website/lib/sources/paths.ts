import { normalizeBaseUrl } from "./defaults"
import type {
  ApiAdapterConfig,
  ContentSource,
  ScrapeAdapterConfig,
  SourceAdapterConfig,
} from "./types"

/** One chapter in a batch (x..y) queue. */
export type ChapterBatchItem = {
  /** 1-based chapter number. */
  chapter: number
  /** Absolute URL the helper should fetch. */
  url: string
}

function joinUrl(baseUrl: string, path: string): string {
  const base = normalizeBaseUrl(baseUrl).replace(/\/+$/, "")
  const rel = path.replace(/^\/+/, "")
  return `${base}/${rel}`
}

function fill(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = vars[key]
    return value == null ? `{${key}}` : encodeURIComponent(String(value))
  })
}

/**
 * Both API and scrape families support chapter-range batching.
 * Paste does not.
 */
export function familySupportsChapterRange(
  family: SourceAdapterConfig["family"]
): boolean {
  return family === "api" || family === "scrape"
}

export function buildSearchUrl(
  adapter: ApiAdapterConfig | ScrapeAdapterConfig,
  query: string,
  page = 1
): string {
  return joinUrl(
    adapter.baseUrl,
    fill(adapter.searchPath, { query, page })
  )
}

/** API: novel detail / chapter list. */
export function buildApiNovelUrl(
  adapter: ApiAdapterConfig,
  id: string
): string {
  return joinUrl(adapter.baseUrl, fill(adapter.novelPath, { id }))
}

/** API: single chapter content. */
export function buildApiChapterUrl(
  adapter: ApiAdapterConfig,
  id: string,
  n: number
): string {
  return joinUrl(adapter.baseUrl, fill(adapter.chapterPath, { id, n }))
}

/** Scrape: novel page (slug). */
export function buildScrapeNovelUrl(
  adapter: ScrapeAdapterConfig,
  slug: string
): string {
  return joinUrl(
    adapter.baseUrl,
    fill(adapter.novelPathPattern, { slug })
  )
}

/** Scrape: single chapter page. */
export function buildScrapeChapterUrl(
  adapter: ScrapeAdapterConfig,
  slug: string,
  n: number
): string {
  return joinUrl(
    adapter.baseUrl,
    fill(adapter.chapterPathPattern, { slug, n })
  )
}

/**
 * Expand chapters from..to into batch queue items.
 * Works for API (Archive) and scrape (Phoenix) sources alike.
 */
export function expandChapterRange(
  source: ContentSource,
  opts: {
    /** API novel id, or scrape novel slug. */
    novelKey: string
    from: number
    to: number
  }
): ChapterBatchItem[] {
  if (!familySupportsChapterRange(source.adapter.family)) {
    throw new Error(`${source.name} does not support chapter-range batching`)
  }
  const from = Math.trunc(opts.from)
  const to = Math.trunc(opts.to)
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 1 || to < from) {
    throw new Error("Chapter range must be integers with 1 ≤ from ≤ to")
  }

  const items: ChapterBatchItem[] = []
  for (let n = from; n <= to; n++) {
    if (source.adapter.family === "api") {
      items.push({
        chapter: n,
        url: buildApiChapterUrl(source.adapter, opts.novelKey, n),
      })
    } else if (source.adapter.family === "scrape") {
      items.push({
        chapter: n,
        url: buildScrapeChapterUrl(source.adapter, opts.novelKey, n),
      })
    }
  }
  return items
}
