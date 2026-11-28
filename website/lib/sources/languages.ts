import type {
  ContentSource,
  SourceLanguage,
  SourceLanguageOrigin,
} from "./types"

/** Languages the UI can pick (excludes Free Text "any"). */
export function selectableLanguages(
  source: ContentSource
): SourceLanguage[] {
  return source.languages.filter((l) => l.code !== "any")
}

/** Effective origin; missing/legacy rows count as catalog. */
export function languageOrigin(
  lang: SourceLanguage | null | undefined
): SourceLanguageOrigin {
  return lang?.origin === "langselector" ? "langselector" : "catalog"
}

export function languageOriginForCode(
  source: ContentSource | null | undefined,
  languageCode: string | null | undefined
): SourceLanguageOrigin {
  if (!source || !languageCode) return "catalog"
  const lang = source.languages.find((l) => l.code === languageCode)
  return languageOrigin(lang)
}

/**
 * Merge discovered `#langselector` languages into a source language list.
 * Never overwrites an existing entry (preserves catalog filterValue).
 * New rows are tagged `origin: "langselector"`.
 */
export function mergeDiscoveredLanguages(
  current: SourceLanguage[],
  discovered: Array<{ code: string; label: string }>,
  selectedCodes: ReadonlySet<string> | readonly string[]
): SourceLanguage[] {
  const selected = new Set<string>()
  if (selectedCodes instanceof Set) {
    for (const code of selectedCodes) {
      const trimmed = code.trim()
      if (trimmed) selected.add(trimmed)
    }
  } else {
    for (const code of selectedCodes) {
      const trimmed = code.trim()
      if (trimmed) selected.add(trimmed)
    }
  }
  if (selected.size === 0) return [...current]

  const byCode = new Map(current.map((l) => [l.code, l]))
  const out = [...current]

  for (const row of discovered) {
    const code = row.code.trim()
    if (!code || !selected.has(code)) continue
    // Keep existing rows as-is (preserves Phoenix country filterValue).
    if (byCode.has(code)) continue
    const next: SourceLanguage = {
      code,
      label: row.label.trim() || code,
      origin: "langselector",
    }
    byCode.set(code, next)
    out.push(next)
  }
  return out
}

export function sourceSupportsLanguagePicker(source: ContentSource): boolean {
  return selectableLanguages(source).length > 1
}

export function languageLabel(
  source: ContentSource,
  code: string
): string {
  return (
    source.languages.find((l) => l.code === code)?.label ?? code
  )
}

/** First language that is not `currentCode`, else null. */
export function defaultOtherLanguage(
  source: ContentSource,
  currentCode: string
): SourceLanguage | null {
  const langs = selectableLanguages(source)
  return langs.find((l) => l.code !== currentCode) ?? null
}

/** Site filter value for helper search (Phoenix country_id, etc.). */
export function languageFilterValue(
  source: ContentSource,
  languageCode: string
): string | null {
  const lang = source.languages.find((l) => l.code === languageCode)
  const value = lang?.filterValue?.trim()
  return value || null
}

export function defaultLanguageCode(source: ContentSource): string {
  const langs = selectableLanguages(source)
  return langs[0]?.code ?? "en"
}
