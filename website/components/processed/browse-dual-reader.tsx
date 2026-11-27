"use client"

import * as React from "react"

import { usePinnedPlayer } from "@/components/processed/pinned-player"
import { useHelperStatus } from "@/hooks/use-helper-status"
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

export function BrowseDualReader({
  voiceNames,
}: {
  voiceNames: Record<string, string>
}) {
  const { state } = useHelperStatus()
  const { openItem, item: playing } = usePinnedPlayer()
  const [items, setItems] = React.useState<HelperProcessedItem[]>([])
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
    setItems((list ?? []).filter((item) => item.bilingual))
    setLoading(false)
  }, [])

  React.useEffect(() => {
    if (state !== "connected") {
      setItems([])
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

  function selectItem(item: HelperProcessedItem) {
    openItem(item, titleFor(item), items.map((entry) => ({
      id: entry.id,
      title: titleFor(entry),
    })))
  }

  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden"
      data-testid="dual-reader-page"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="font-heading text-xl font-medium">Dual-reader</h1>
        <span className="text-sm text-muted-foreground">
          {items.length} bilingual run{items.length === 1 ? "" : "s"}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">
        Interleaved L1/L2 chapters. Open one to read both columns side by side.
      </p>

      {state !== "connected" ? (
        <p className="text-sm text-muted-foreground">
          Connect the local helper to load dual-language runs.
        </p>
      ) : loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No bilingual runs yet. Process a chapter in Kitchen dual language.
        </p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto rounded-xl border border-border bg-card p-2">
          {items.map((item) => {
            const active = playing?.id === item.id
            return (
              <li key={item.id}>
                <button
                  type="button"
                  data-testid={`dual-reader-item-${item.id}`}
                  className={cn(
                    "flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                    active
                      ? "bg-primary/15 text-foreground"
                      : "hover:bg-muted/80"
                  )}
                  onClick={() => selectItem(item)}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {titleFor(item)}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {relativeDayLabel(item.finishedAt)}
                      {item.secondaryVoiceId
                        ? ` · +${voiceNames[item.secondaryVoiceId] ?? "L2"}`
                        : null}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {formatDuration(item.durationSeconds)}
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
