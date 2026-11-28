"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { usePinnedPlayer } from "@/components/processed/pinned-player"
import { useHelperStatus } from "@/hooks/use-helper-status"
import {
  buildDualEntries,
  type DualEntry,
} from "@/lib/dual-reader-entries"
import {
  fetchProcessed,
  type HelperProcessedItem,
} from "@/lib/helper"
import {
  formatDuration,
  processedItemTitle,
  relativeDayLabel,
} from "@/lib/processed-title"
import { listSources } from "@/lib/sources/registry"
import { loadUserSources } from "@/lib/sources/storage"
import { cn } from "@/lib/utils"

function finishedMs(item: HelperProcessedItem): number {
  if (!item.finishedAt) return 0
  const value = Date.parse(item.finishedAt)
  return Number.isFinite(value) ? value : 0
}

export function BrowseDualReader({
  voiceNames,
}: {
  voiceNames: Record<string, string>
}) {
  const router = useRouter()
  const { state } = useHelperStatus()
  const { openDualPair, dualPair, item: playing } = usePinnedPlayer()
  const [entries, setEntries] = React.useState<DualEntry[]>([])
  const [loading, setLoading] = React.useState(true)

  const sourceNameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const source of listSources(loadUserSources())) {
      map.set(source.id, source.name)
    }
    return map
  }, [])

  const reload = React.useCallback(async () => {
    setLoading(true)
    const list = await fetchProcessed()
    setEntries(buildDualEntries(list ?? []))
    setLoading(false)
  }, [])

  React.useEffect(() => {
    if (state !== "connected") {
      setEntries([])
      setLoading(false)
      return
    }
    void reload()
  }, [state, reload])

  function titleFor(item: HelperProcessedItem): string {
    return processedItemTitle(item, {
      sourceName: item.sourceId ? sourceNameById.get(item.sourceId) : null,
      voiceName: voiceNames[item.voiceId],
    })
  }

  function selectEntry(entry: DualEntry) {
    openDualPair(entry.primary, entry.secondary, {
      primary: titleFor(entry.primary),
      secondary: titleFor(entry.secondary),
    })
    router.push(`/processed/${entry.primary.id}`)
  }

  function entryActive(entry: DualEntry): boolean {
    if (dualPair) {
      return (
        dualPair.primary.id === entry.primary.id &&
        dualPair.secondary.id === entry.secondary.id
      )
    }
    if (!playing) return false
    return (
      playing.id === entry.primary.id || playing.id === entry.secondary.id
    )
  }

  function entryTitle(entry: DualEntry): string {
    const chapter =
      entry.primary.chapter != null ? `ch ${entry.primary.chapter}` : "chapter"
    const source = entry.primary.sourceId
      ? sourceNameById.get(entry.primary.sourceId)
      : null
    return source ? `${source} · ${chapter}` : chapter
  }

  function entrySubtitle(entry: DualEntry): string {
    const v1 = voiceNames[entry.primary.voiceId] ?? "L1"
    const v2 = voiceNames[entry.secondary.voiceId] ?? "L2"
    const when = relativeDayLabel(
      finishedMs(entry.secondary) >= finishedMs(entry.primary)
        ? entry.secondary.finishedAt
        : entry.primary.finishedAt
    )
    return `${when} · ${v1} + ${v2}`
  }

  function entryDuration(entry: DualEntry): number | null {
    const a = entry.primary.durationSeconds ?? 0
    const b = entry.secondary.durationSeconds ?? 0
    if (!entry.primary.durationSeconds && !entry.secondary.durationSeconds) {
      return null
    }
    return a + b
  }

  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden"
      data-testid="dual-reader-page"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="font-heading text-xl font-medium">Dual-reader</h1>
        <span className="text-sm text-muted-foreground">
          {entries.length} dual chapter{entries.length === 1 ? "" : "s"}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">
        Kitchen dual pairs. Open a chapter for the full dual reader (L1 and L2
        side by side, each paragraph in L1 then L2).
      </p>

      {state !== "connected" ? (
        <p className="text-sm text-muted-foreground">
          Connect the local helper to load dual-language chapters.
        </p>
      ) : loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No dual chapters yet. Process a chapter in Kitchen dual language
          (creates L1 and L2 jobs).
        </p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto rounded-xl border border-border bg-card p-2">
          {entries.map((entry) => {
            const active = entryActive(entry)
            return (
              <li key={entry.key}>
                <button
                  type="button"
                  data-testid={`dual-reader-pair-${entry.key}`}
                  className={cn(
                    "flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                    active
                      ? "bg-primary/15 text-foreground"
                      : "hover:bg-muted/80"
                  )}
                  onClick={() => selectEntry(entry)}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {entryTitle(entry)}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {entrySubtitle(entry)}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {formatDuration(entryDuration(entry))}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
