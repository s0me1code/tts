import {
  ARCHIVE_API_PATHS,
  hostsFromBaseUrl,
  normalizeBaseUrl,
  PHOENIX_SCRAPE_PATHS,
} from "./defaults"
import type { ContentSource, NewSourceInput, SourceLanguage } from "./types"

function slugId(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
  const suffix = Math.random().toString(36).slice(2, 8)
  return `${base || "source"}-${suffix}`
}

/** Normalize a language the user typed in. */
export function makeLanguage(input: {
  label: string
  code?: string
  filterValue?: string
}): SourceLanguage {
  const label = input.label.trim()
  if (!label) throw new Error("Language label is required")
  const code = (input.code?.trim() || label)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 16)
  if (!code) throw new Error("Language code is required")
  const filterValue = input.filterValue?.trim()
  return filterValue
    ? { code, label, filterValue, origin: "catalog" }
    : { code, label, origin: "catalog" }
}

function buildAdapter(input: NewSourceInput, baseUrl: string) {
  const paths = input.paths ?? {}
  if (input.family === "api") {
    return {
      family: "api" as const,
      baseUrl,
      searchPath: paths.searchPath?.trim() || ARCHIVE_API_PATHS.searchPath,
      novelPath: paths.novelPath?.trim() || ARCHIVE_API_PATHS.novelPath,
      chapterPath: paths.chapterPath?.trim() || ARCHIVE_API_PATHS.chapterPath,
    }
  }
  return {
    family: "scrape" as const,
    baseUrl,
    searchPath: paths.searchPath?.trim() || PHOENIX_SCRAPE_PATHS.searchPath,
    novelPathPattern:
      paths.novelPathPattern?.trim() || PHOENIX_SCRAPE_PATHS.novelPathPattern,
    chapterPathPattern:
      paths.chapterPathPattern?.trim() ||
      PHOENIX_SCRAPE_PATHS.chapterPathPattern,
    chaptersAjaxPath:
      paths.chaptersAjaxPath?.trim() || PHOENIX_SCRAPE_PATHS.chaptersAjaxPath,
  }
}

function validateInput(input: NewSourceInput): string {
  const baseUrl = normalizeBaseUrl(input.baseUrl)
  if (!baseUrl) throw new Error("Base URL is required")
  if (!input.name.trim()) throw new Error("Name is required")
  if (input.languages.length === 0) {
    throw new Error("Add at least one language")
  }
  return baseUrl
}

export function createUserSource(input: NewSourceInput): ContentSource {
  const baseUrl = validateInput(input)
  const host = hostsFromBaseUrl(baseUrl)[0] ?? baseUrl
  return {
    id: slugId(input.name),
    name: input.name.trim(),
    summary:
      input.family === "api"
        ? `User-added API source (${host}). Archive-shaped JSON contract.`
        : `User-added scrape source (${host}). Phoenix / NovelFire HTML contract.`,
    status: "wip",
    builtin: false,
    languages: input.languages,
    supportsChapterRange: true,
    adapter: buildAdapter(input, baseUrl),
  }
}

/** Update an existing source (user-added or builtin override). Keeps id. */
export function updateUserSource(
  existing: ContentSource,
  input: NewSourceInput
): ContentSource {
  if (existing.adapter.family === "paste") {
    throw new Error("Free Text cannot be edited as an API/scrape source")
  }
  const baseUrl = validateInput(input)
  const host = hostsFromBaseUrl(baseUrl)[0] ?? baseUrl
  return {
    ...existing,
    name: input.name.trim(),
    summary: existing.builtin
      ? existing.summary
      : input.family === "api"
        ? `User-added API source (${host}). Archive-shaped JSON contract.`
        : `User-added scrape source (${host}). Phoenix / NovelFire HTML contract.`,
    languages: input.languages,
    supportsChapterRange: true,
    adapter: buildAdapter(input, baseUrl),
  }
}
