import type { ContentSource, SourceLanguage } from "./types"

/** Languages the UI can pick (excludes Free Text "any"). */
export function selectableLanguages(
  source: ContentSource
): SourceLanguage[] {
  return source.languages.filter((l) => l.code !== "any")
}

/**
 * Merge discovered `#langselector` languages into a source language list.
 * Never overwrites an existing entry that already has `filterValue` (e.g. zh/ja).
 * Existing codes without filterValue keep their row; new codes are appended.
 */
export function mergeDiscoveredLanguages(
  current: SourceLanguage[],
  discovered: Array<{ code: string; label: string }>,
  selectedCodes: ReadonlySet<string> | readonly string[]
): SourceLanguage[] {
  const selected =
    selectedCodes instanceof Set
      ? selectedCodes
      : new Set(selectedCodes.map((c) => c.trim()).filter(Boolean))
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
