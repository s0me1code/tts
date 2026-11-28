/**
 * Content sources: Mihon-style adapters the helper can fetch from.
 *
 * Two user-addable families (reference sites = presets):
 * - api    → Novel Archive JSON contract
 * - scrape → Novel Phoenix / NovelFire HTML+ajax contract
 */

export type SourceStatus = "working" | "broken" | "wip"

/** Which adapter family this source uses. */
export type SourceFamily = "api" | "scrape" | "paste"

/** How chapter text is obtained for this language on a source. */
export type SourceLanguageOrigin = "catalog" | "langselector"

export type SourceLanguage = {
  /** BCP-ish code for UI (en, zh, ja, …). */
  code: string
  label: string
  /**
   * Value sent to the site when filtering (Phoenix country_id, etc.).
   * Optional for API sources that only tag language on results.
   */
  filterValue?: string
  /**
   * `catalog` = native scrape/API body (default).
   * `langselector` = scrape original then Google-translate (Phoenix menu).
   */
  origin?: SourceLanguageOrigin
}

/**
 * Novel Archive–shaped JSON API.
 * Placeholders: {query} {page} {id} {n}
 */
export type ApiAdapterConfig = {
  family: "api"
  baseUrl: string
  searchPath: string
  novelPath: string
  chapterPath: string
}

/**
 * Novel Phoenix / NovelFire–shaped scrape.
 * Placeholders: {query} {page} {slug} {n}
 *
 * Batch (chapters x..y) uses the same flow as API sources:
 * search → pick novel (slug) → expand chapterPathPattern for each n in [x, y].
 * chaptersAjaxPath is used when listing/discovering chapter numbers.
 */
export type ScrapeAdapterConfig = {
  family: "scrape"
  baseUrl: string
  searchPath: string
  novelPathPattern: string
  /** One chapter page; `{n}` is the chapter number for batch x..y. */
  chapterPathPattern: string
  chaptersAjaxPath: string
}

export type PasteAdapterConfig = {
  family: "paste"
}

export type SourceAdapterConfig =
  | ApiAdapterConfig
  | ScrapeAdapterConfig
  | PasteAdapterConfig

export type ContentSource = {
  id: string
  name: string
  summary: string
  status: SourceStatus
  /** Shipped with the app; cannot be removed. */
  builtin: boolean
  languages: SourceLanguage[]
  /**
   * True for api + scrape (both support search → chapters x..y batch jobs).
   * False for paste.
   */
  supportsChapterRange: boolean
  adapter: SourceAdapterConfig
}

/**
 * A novel the user saved under a site source (Kitchen From + Sources children).
 * Not a ContentSource — site adapters stay separate.
 */
export type SavedPick = {
  id: string
  /** Parent ContentSource.id (api or scrape). */
  sourceId: string
  title: string
  /** API novel id or scrape slug. */
  novelKey: string
  /**
   * Language code from the site's `languages` list (e.g. en, zh, ja).
   * Used for search filters and dual-language pairing.
   */
  languageCode: string
  /** Highest successfully processed chapter; 0 if none. */
  lastChapter: number
  createdAt: string
}

/** Fields the Add Source form collects (api | scrape only). */
export type NewSourceInput = {
  name: string
  family: "api" | "scrape"
  baseUrl: string
  languages: SourceLanguage[]
  /** Optional path overrides; empty → family defaults. */
  paths?: Partial<
    Pick<
      ApiAdapterConfig,
      "searchPath" | "novelPath" | "chapterPath"
    > &
      Pick<
        ScrapeAdapterConfig,
        | "searchPath"
        | "novelPathPattern"
        | "chapterPathPattern"
        | "chaptersAjaxPath"
      >
  >
}
