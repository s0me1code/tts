import type { ContentSource, SavedPick } from "./types"

const STORAGE_KEY = "tts.user-sources.v1"
const PICKS_STORAGE_KEY = "tts.saved-picks.v1"

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined"
}

export function loadUserSources(): ContentSource[] {
  if (!isBrowser()) return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isContentSource)
  } catch {
    return []
  }
}

export function saveUserSources(sources: ContentSource[]): void {
  if (!isBrowser()) return
  // Keep user-added sources and builtin overrides (same id as a builtin).
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sources))
}

export function loadSavedPicks(): SavedPick[] {
  if (!isBrowser()) return []
  try {
    const raw = localStorage.getItem(PICKS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    const out: SavedPick[] = []
    for (const item of parsed) {
      const pick = normalizeSavedPick(item)
      if (pick) out.push(pick)
    }
    return out
  } catch {
    return []
  }
}

export function saveSavedPicks(picks: SavedPick[]): void {
  if (!isBrowser()) return
  localStorage.setItem(PICKS_STORAGE_KEY, JSON.stringify(picks))
}

function isContentSource(value: unknown): value is ContentSource {
  if (!value || typeof value !== "object") return false
  const s = value as ContentSource
  return (
    typeof s.id === "string" &&
    typeof s.name === "string" &&
    typeof s.adapter === "object" &&
    s.adapter != null &&
    "family" in s.adapter
  )
}

function normalizeSavedPick(value: unknown): SavedPick | null {
  if (!value || typeof value !== "object") return null
  const raw = value as Record<string, unknown>
  if (
    typeof raw.id !== "string" ||
    typeof raw.sourceId !== "string" ||
    typeof raw.title !== "string" ||
    typeof raw.novelKey !== "string" ||
    typeof raw.lastChapter !== "number" ||
    typeof raw.createdAt !== "string"
  ) {
    return null
  }
  const languageCode =
    typeof raw.languageCode === "string" && raw.languageCode.trim()
      ? raw.languageCode.trim()
      : "en"
  return {
    id: raw.id,
    sourceId: raw.sourceId,
    title: raw.title,
    novelKey: raw.novelKey,
    languageCode,
    lastChapter: raw.lastChapter,
    createdAt: raw.createdAt,
  }
}
