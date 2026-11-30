import type { VoiceDelivery } from "@/lib/voice-affordability"

export const BROWSE_VOICE_FILTERS_KEY = "tts.browse-voices.filters"

export type BrowseVoiceFilters = {
  search: string
  genders: string[]
  languages: string[]
  deliveries: VoiceDelivery[]
  engines: string[]
}

export const EMPTY_BROWSE_VOICE_FILTERS: BrowseVoiceFilters = {
  search: "",
  genders: [],
  languages: [],
  deliveries: [],
  engines: [],
}

export function parseBrowseVoiceFilters(
  params: URLSearchParams
): BrowseVoiceFilters | null {
  const hasAny =
    params.has("q") ||
    params.has("gender") ||
    params.has("lang") ||
    params.has("delivery") ||
    params.has("engine")
  if (!hasAny) return null

  return {
    search: params.get("q")?.trim() ?? "",
    genders: splitMulti(params.getAll("gender")),
    languages: splitMulti(params.getAll("lang")),
    deliveries: splitMulti(params.getAll("delivery")).filter(
      (v): v is VoiceDelivery =>
        v === "local" || v === "cloud" || v === "nc"
    ),
    engines: splitMulti(params.getAll("engine")),
  }
}

export function browseVoiceFiltersToSearchParams(
  filters: BrowseVoiceFilters
): URLSearchParams {
  const params = new URLSearchParams()
  const search = filters.search.trim()
  if (search) params.set("q", search)
  for (const gender of filters.genders) {
    if (gender) params.append("gender", gender)
  }
  for (const language of filters.languages) {
    if (language) params.append("lang", language)
  }
  for (const delivery of filters.deliveries) {
    if (delivery) params.append("delivery", delivery)
  }
  for (const engine of filters.engines) {
    if (engine) params.append("engine", engine)
  }
  return params
}

export function readStoredBrowseVoiceFilters(): BrowseVoiceFilters | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(BROWSE_VOICE_FILTERS_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== "object" || parsed === null) return null
    const record = parsed as Record<string, unknown>
    return {
      search: typeof record.search === "string" ? record.search : "",
      genders: Array.isArray(record.genders)
        ? record.genders.filter((v): v is string => typeof v === "string")
        : [],
      languages: Array.isArray(record.languages)
        ? record.languages.filter((v): v is string => typeof v === "string")
        : [],
      deliveries: Array.isArray(record.deliveries)
        ? record.deliveries.filter(
            (v): v is VoiceDelivery =>
              v === "local" || v === "cloud" || v === "nc"
          )
        : [],
      engines: Array.isArray(record.engines)
        ? record.engines.filter((v): v is string => typeof v === "string")
        : [],
    }
  } catch {
    return null
  }
}

export function writeStoredBrowseVoiceFilters(
  filters: BrowseVoiceFilters
): void {
  if (typeof window === "undefined") return
  const empty =
    !filters.search.trim() &&
    filters.genders.length === 0 &&
    filters.languages.length === 0 &&
    filters.deliveries.length === 0 &&
    filters.engines.length === 0
  if (empty) {
    window.localStorage.removeItem(BROWSE_VOICE_FILTERS_KEY)
    return
  }
  window.localStorage.setItem(
    BROWSE_VOICE_FILTERS_KEY,
    JSON.stringify({
      search: filters.search,
      genders: filters.genders,
      languages: filters.languages,
      deliveries: filters.deliveries,
      engines: filters.engines,
    })
  )
}

function splitMulti(values: string[]): string[] {
  const out: string[] = []
  for (const value of values) {
    for (const part of value.split(",")) {
      const trimmed = part.trim()
      if (trimmed && !out.includes(trimmed)) out.push(trimmed)
    }
  }
  return out
}
