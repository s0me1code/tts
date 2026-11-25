import { hostsFromBaseUrl } from "./defaults"
import { BUILTIN_SOURCES } from "./presets"
import type { ContentSource } from "./types"

/**
 * Builtins first (with user overrides by id), then extra user-added sources.
 * Saving an edited builtin writes an override into user storage under the same id.
 */
export function mergeSources(
  builtins: ContentSource[],
  user: ContentSource[]
): ContentSource[] {
  const builtinIds = new Set(builtins.map((s) => s.id))
  const overrides = new Map(
    user.filter((s) => builtinIds.has(s.id)).map((s) => [s.id, s])
  )
  const extras = user.filter((s) => !builtinIds.has(s.id))
  return [
    ...builtins.map((b) => overrides.get(b.id) ?? b),
    ...extras,
  ]
}

export function isBuiltinOverridden(
  sourceId: string,
  user: ContentSource[],
  builtins: ContentSource[] = BUILTIN_SOURCES
): boolean {
  return (
    builtins.some((b) => b.id === sourceId) &&
    user.some((u) => u.id === sourceId)
  )
}

export function listSources(user: ContentSource[]): ContentSource[] {
  return mergeSources(BUILTIN_SOURCES, user)
}

export function websiteOf(source: ContentSource): string {
  if (source.adapter.family === "paste") return ""
  return source.adapter.baseUrl
}

export function familyLabel(
  family: ContentSource["adapter"]["family"]
): string {
  switch (family) {
    case "api":
      return "API"
    case "scrape":
      return "Scrape"
    case "paste":
      return "Paste"
  }
}

export function languagesLabel(source: ContentSource): string {
  if (source.languages.length === 0) return "—"
  if (source.languages.some((l) => l.code === "any")) return "Any"
  return source.languages.map((l) => l.label).join(", ")
}

export function matchSourceForUrl(
  url: string,
  sources: ContentSource[] = BUILTIN_SOURCES
): ContentSource | null {
  let host: string
  let path: string
  try {
    const parsed = new URL(url)
    host = parsed.hostname.replace(/^www\./, "").toLowerCase()
    path = parsed.pathname
  } catch {
    return null
  }

  for (const source of sources) {
    if (source.adapter.family === "paste") continue
    const hosts = hostsFromBaseUrl(source.adapter.baseUrl)
    const hostHit = hosts.some((h) => {
      const bare = h.replace(/^www\./, "").toLowerCase()
      return host === bare || host.endsWith(`.${bare}`)
    })
    if (!hostHit) continue

    if (source.adapter.family === "api") {
      return source
    }

    // scrape: prefer chapter/novel path hints from patterns
    const novelHint = source.adapter.novelPathPattern.split("/")[0] ?? "novel"
    const chapterHint = "chapter-"
    if (path.includes(`/${novelHint}/`) || path.includes(chapterHint)) {
      return source
    }
    return source
  }
  return null
}
