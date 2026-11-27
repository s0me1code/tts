import type { ContentSource, SavedPick } from "./types"

function slugId(title: string): string {
  const base = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
  const suffix = Math.random().toString(36).slice(2, 8)
  return `pick-${base || "novel"}-${suffix}`
}

export function createSavedPick(input: {
  sourceId: string
  title: string
  novelKey: string
  languageCode?: string
  lastChapter?: number
}): SavedPick {
  const title = input.title.trim()
  const novelKey = input.novelKey.trim()
  const sourceId = input.sourceId.trim()
  const languageCode = (input.languageCode ?? "en").trim() || "en"
  if (!title) throw new Error("Title is required")
  if (!novelKey) throw new Error("Novel key is required")
  if (!sourceId) throw new Error("Source id is required")
  return {
    id: slugId(title),
    sourceId,
    title,
    novelKey,
    languageCode,
    lastChapter: Math.max(0, Math.trunc(input.lastChapter ?? 0)),
    createdAt: new Date().toISOString(),
  }
}

export function bumpSavedPickChapter(
  pick: SavedPick,
  chapter: number
): SavedPick {
  const n = Math.trunc(chapter)
  if (!Number.isFinite(n) || n < 1) return pick
  if (n <= pick.lastChapter) return pick
  return { ...pick, lastChapter: n }
}

export function picksForSource(
  picks: SavedPick[],
  sourceId: string
): SavedPick[] {
  return picks
    .filter((p) => p.sourceId === sourceId)
    .slice()
    .sort((a, b) => a.title.localeCompare(b.title))
}

/** Kitchen From menu: each pick with its parent site label. */
export type SavedPickWithSite = SavedPick & {
  siteName: string
  siteFamily: "api" | "scrape"
}

export function listSavedPicksWithSites(
  picks: SavedPick[],
  sources: ContentSource[]
): SavedPickWithSite[] {
  const byId = new Map(sources.map((s) => [s.id, s]))
  const out: SavedPickWithSite[] = []
  for (const pick of picks) {
    const site = byId.get(pick.sourceId)
    if (!site) continue
    if (site.adapter.family !== "api" && site.adapter.family !== "scrape") {
      continue
    }
    out.push({
      ...pick,
      siteName: site.name,
      siteFamily: site.adapter.family,
    })
  }
  return out.sort((a, b) => {
    const byTitle = a.title.localeCompare(b.title)
    if (byTitle !== 0) return byTitle
    return a.siteName.localeCompare(b.siteName)
  })
}
