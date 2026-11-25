import type { ContentSource } from "./types"

const STORAGE_KEY = "tts.user-sources.v1"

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
