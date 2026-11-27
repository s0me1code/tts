import type { ContentSource, SourceLanguage } from "./types"

/** Languages the UI can pick (excludes Free Text "any"). */
export function selectableLanguages(
  source: ContentSource
): SourceLanguage[] {
  return source.languages.filter((l) => l.code !== "any")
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
