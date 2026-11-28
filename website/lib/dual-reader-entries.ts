import type { HelperProcessedItem } from "@/lib/helper"

/** Kitchen dual L1+L2 mono pair for the same pick + chapter. */
export type DualEntry = {
  kind: "pair"
  key: string
  primary: HelperProcessedItem
  secondary: HelperProcessedItem
}

function finishedMs(item: HelperProcessedItem): number {
  if (!item.finishedAt) return 0
  const value = Date.parse(item.finishedAt)
  return Number.isFinite(value) ? value : 0
}

/**
 * Kitchen dual Process enqueues two mono runs (same pick + chapter).
 * Pair those for Dual-reader.
 */
export function buildDualEntries(
  items: HelperProcessedItem[]
): DualEntry[] {
  const groups = new Map<string, HelperProcessedItem[]>()
  for (const item of items) {
    if (!item.savedPickId || item.chapter == null) continue
    const key = `${item.savedPickId}:${item.chapter}`
    const list = groups.get(key) ?? []
    list.push(item)
    groups.set(key, list)
  }

  const pairs: DualEntry[] = []
  for (const [key, group] of groups) {
    if (group.length < 2) continue
    const byVoice = new Map<string, HelperProcessedItem>()
    for (const item of [...group].sort(
      (a, b) => finishedMs(b) - finishedMs(a)
    )) {
      if (!byVoice.has(item.voiceId)) byVoice.set(item.voiceId, item)
      if (byVoice.size >= 2) break
    }
    if (byVoice.size < 2) continue
    const [primary, secondary] = [...byVoice.values()].sort(
      (a, b) => finishedMs(a) - finishedMs(b)
    )
    pairs.push({
      kind: "pair",
      key,
      primary: primary!,
      secondary: secondary!,
    })
  }

  return pairs.sort((a, b) => {
    const aTime = Math.max(finishedMs(a.primary), finishedMs(a.secondary))
    const bTime = Math.max(finishedMs(b.primary), finishedMs(b.secondary))
    return bTime - aTime
  })
}
