import type { HelperProcessedItem } from "@/lib/helper"

export function processedItemTitle(
  item: HelperProcessedItem,
  opts: {
    sourceName?: string | null
    voiceName?: string | null
  } = {}
): string {
  const dualTag = item.bilingual ? " · dual" : ""
  if (item.sourceId) {
    const source = opts.sourceName?.trim() || item.sourceId
    if (item.chapter != null) return `${source} · ch ${item.chapter}${dualTag}`
    return `${source}${dualTag}`
  }
  const base = opts.voiceName?.trim() || "Free text"
  return `${base}${dualTag}`
}

export function formatDuration(seconds: number | null): string {
  if (seconds == null || !Number.isFinite(seconds)) return "—"
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  if (m <= 0) return `${s}s`
  return `${m}m ${s.toString().padStart(2, "0")}s`
}

export function relativeDayLabel(iso: string | null, now = new Date()): string {
  if (!iso) return "Unknown date"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "Unknown date"
  const startToday = new Date(now)
  startToday.setHours(0, 0, 0, 0)
  const startThat = new Date(date)
  startThat.setHours(0, 0, 0, 0)
  const diffDays = Math.round(
    (startToday.getTime() - startThat.getTime()) / (24 * 60 * 60 * 1000)
  )
  if (diffDays <= 0) return "Today"
  if (diffDays === 1) return "Yesterday"
  if (diffDays < 7) return "This week"
  return "Older"
}

export function dateBucket(
  iso: string | null,
  now = new Date()
): "today" | "week" | "older" | "unknown" {
  if (!iso) return "unknown"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "unknown"
  const startToday = new Date(now)
  startToday.setHours(0, 0, 0, 0)
  const startThat = new Date(date)
  startThat.setHours(0, 0, 0, 0)
  const diffDays = Math.round(
    (startToday.getTime() - startThat.getTime()) / (24 * 60 * 60 * 1000)
  )
  if (diffDays <= 0) return "today"
  if (diffDays < 7) return "week"
  return "older"
}
