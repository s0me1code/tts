"use client"

import * as React from "react"
import { motion } from "motion/react"

import { useSetInsetAside } from "@/components/inset-aside"
import { AddToPlaylistSelect } from "@/components/processed/add-to-playlist-select"
import { NewPlaylistAside } from "@/components/processed/new-playlist-aside"
import { usePinnedPlayer } from "@/components/processed/pinned-player"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { FilterSelect } from "@/components/ui/filter-select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useHelperStatus } from "@/hooks/use-helper-status"
import { easeInOutTransition } from "@/lib/animation"
import {
  addToPlaylist,
  fetchPlaylists,
  fetchProcessed,
  type HelperPlaylist,
  type HelperProcessedItem,
} from "@/lib/helper"
import {
  dateBucket,
  formatDuration,
  processedItemTitle,
  relativeDayLabel,
} from "@/lib/processed-title"
import { listSources } from "@/lib/sources/registry"
import { loadUserSources } from "@/lib/sources/storage"
import { cn } from "@/lib/utils"

type GroupBy = "source" | "voice" | "day" | "none"

function FilterTag({
  label,
  selected,
  onToggle,
}: {
  label: string
  selected: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={selected}
      className={cn(
        "rounded-md px-3 py-1.5 text-sm transition-colors",
        "ring-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        selected
          ? "bg-primary text-primary-foreground ring-primary"
          : "bg-muted/60 text-foreground/80 ring-transparent hover:bg-muted"
      )}
    >
      {label}
    </button>
  )
}

export function BrowseProcessed({
  voiceNames,
}: {
  voiceNames: Record<string, string>
}) {
  const { state } = useHelperStatus()
  const setAside = useSetInsetAside()
  const { openItem, item: playing, releaseAside, restoreAside } =
    usePinnedPlayer()
  const [items, setItems] = React.useState<HelperProcessedItem[]>([])
  const [playlists, setPlaylists] = React.useState<HelperPlaylist[]>([])
  const [loading, setLoading] = React.useState(true)
  const [search, setSearch] = React.useState("")
  const [selectedVoices, setSelectedVoices] = React.useState<Set<string>>(
    () => new Set()
  )
  const [selectedModels, setSelectedModels] = React.useState<Set<string>>(
    () => new Set()
  )
  const [selectedSources, setSelectedSources] = React.useState<Set<string>>(
    () => new Set()
  )
  const [chapteredOnly, setChapteredOnly] = React.useState(false)
  const [freeTextOnly, setFreeTextOnly] = React.useState(false)
  const [dateFilter, setDateFilter] = React.useState<
    "all" | "today" | "week" | "older"
  >("all")
  const [groupBy, setGroupBy] = React.useState<GroupBy>("source")
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [playlistError, setPlaylistError] = React.useState<string | null>(null)
  const [createForRunId, setCreateForRunId] = React.useState<string | null>(
    null
  )

  const sources = React.useMemo(() => listSources(loadUserSources()), [])
  const sourceNameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const source of sources) map.set(source.id, source.name)
    return map
  }, [sources])

  const reload = React.useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    const [processed, lists] = await Promise.all([
      fetchProcessed(undefined, signal, 500),
      fetchPlaylists(undefined, signal),
    ])
    if (signal?.aborted) return
    setItems(processed ?? [])
    setPlaylists(lists ?? [])
    setLoading(false)
  }, [])

  React.useEffect(() => {
    if (state === "checking") return
    if (state !== "connected") {
      setItems([])
      setPlaylists([])
      setLoading(false)
      return
    }
    const controller = new AbortController()
    void reload(controller.signal)
    return () => controller.abort()
  }, [state, reload])

  const voiceOptions = React.useMemo(() => {
    const ids = [...new Set(items.map((i) => i.voiceId).filter(Boolean))]
    return ids.sort((a, b) =>
      (voiceNames[a] ?? a).localeCompare(voiceNames[b] ?? b)
    )
  }, [items, voiceNames])

  const modelOptions = React.useMemo(
    () => [...new Set(items.map((i) => i.modelId).filter(Boolean))].sort(),
    [items]
  )

  const sourceOptions = React.useMemo(() => {
    const ids = [...new Set(items.map((i) => i.sourceId).filter(Boolean))] as string[]
    return ids.sort((a, b) =>
      (sourceNameById.get(a) ?? a).localeCompare(sourceNameById.get(b) ?? b)
    )
  }, [items, sourceNameById])

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (q) {
        const title = processedItemTitle(item, {
          sourceName: item.sourceId
            ? sourceNameById.get(item.sourceId)
            : null,
          voiceName: voiceNames[item.voiceId],
        }).toLowerCase()
        if (
          !item.text.toLowerCase().includes(q) &&
          !title.includes(q) &&
          !(voiceNames[item.voiceId] ?? "").toLowerCase().includes(q)
        ) {
          return false
        }
      }
      if (selectedVoices.size > 0 && !selectedVoices.has(item.voiceId)) {
        return false
      }
      if (selectedModels.size > 0 && !selectedModels.has(item.modelId)) {
        return false
      }
      if (selectedSources.size > 0) {
        if (!item.sourceId || !selectedSources.has(item.sourceId)) return false
      }
      if (chapteredOnly && item.chapter == null) return false
      if (freeTextOnly && item.sourceId) return false
      if (dateFilter !== "all") {
        const bucket = dateBucket(item.finishedAt)
        if (bucket !== dateFilter) return false
      }
      return true
    })
  }, [
    items,
    search,
    selectedVoices,
    selectedModels,
    selectedSources,
    chapteredOnly,
    freeTextOnly,
    dateFilter,
    sourceNameById,
    voiceNames,
  ])

  const groups = React.useMemo(() => {
    if (groupBy === "none") {
      return [{ key: "all", label: "All", items: filtered }]
    }
    const map = new Map<string, { label: string; items: HelperProcessedItem[] }>()
    for (const item of filtered) {
      let key: string
      let label: string
      if (groupBy === "source") {
        if (!item.sourceId) {
          key = "free-text"
          label = "Free text"
        } else {
          key = item.sourceId
          label = sourceNameById.get(item.sourceId) ?? item.sourceId
        }
      } else if (groupBy === "voice") {
        key = item.voiceId || "unknown-voice"
        label = voiceNames[item.voiceId] ?? item.voiceId ?? "Unknown voice"
      } else {
        key = relativeDayLabel(item.finishedAt)
        label = key
      }
      const entry = map.get(key) ?? { label, items: [] }
      entry.items.push(item)
      map.set(key, entry)
    }
    return [...map.entries()].map(([key, value]) => ({
      key,
      label: value.label,
      items: value.items,
    }))
  }, [filtered, groupBy, sourceNameById, voiceNames])

  const groupKeysSignature = `${groupBy}:${groups.map((g) => g.key).join("|")}`
  const groupKeys = React.useMemo(
    () => groups.map((g) => g.key),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by signature
    [groupKeysSignature]
  )
  const [openGroups, setOpenGroups] = React.useState<string[] | undefined>(
    undefined
  )

  // Reset expanded panels when group-by / available groups change.
  React.useEffect(() => {
    setOpenGroups(groupKeys)
  }, [groupKeys])

  // Selecting a row ensures its group stays open without remounting.
  React.useEffect(() => {
    if (!selectedId) return
    const match = groups.find((g) => g.items.some((i) => i.id === selectedId))
    if (!match) return
    setOpenGroups((prev) => {
      const current = prev ?? groupKeys
      return current.includes(match.key) ? current : [...current, match.key]
    })
  }, [selectedId, groupKeys, groups])

  function titleFor(item: HelperProcessedItem): string {
    return processedItemTitle(item, {
      sourceName: item.sourceId ? sourceNameById.get(item.sourceId) : null,
      voiceName: voiceNames[item.voiceId],
    })
  }

  function selectItem(item: HelperProcessedItem) {
    setSelectedId(item.id)
    openItem(item, titleFor(item))
  }

  async function onAddToPlaylist(runId: string, playlistId: string) {
    setPlaylistError(null)
    const result = await addToPlaylist(playlistId, runId)
    if (!result.ok) setPlaylistError(result.error)
    else void reload()
  }

  function onCreatePlaylist(runId: string) {
    setPlaylistError(null)
    releaseAside()
    setCreateForRunId(runId)
  }

  React.useEffect(() => {
    if (!createForRunId) return
    const runId = createForRunId
    setAside(
      <NewPlaylistAside
        onClose={() => {
          setCreateForRunId(null)
          restoreAside()
        }}
        onCreated={async (playlist) => {
          setPlaylistError(null)
          const result = await addToPlaylist(playlist.id, runId)
          if (!result.ok) setPlaylistError(result.error)
          else void reload()
          setCreateForRunId(null)
          restoreAside()
        }}
      />
    )
    return () => setAside(null)
  }, [createForRunId, setAside, restoreAside, reload])

  const activeFilterCount =
    (search.trim() ? 1 : 0) +
    selectedVoices.size +
    selectedModels.size +
    selectedSources.size +
    (chapteredOnly ? 1 : 0) +
    (freeTextOnly ? 1 : 0) +
    (dateFilter !== "all" ? 1 : 0)

  return (
    <div className="flex min-h-0 flex-1 gap-5 overflow-hidden">
      <aside className="flex max-h-full w-72 shrink-0 flex-col self-start overflow-y-auto rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-heading text-base font-medium">All</h1>
          <span className="text-sm text-muted-foreground">
            {filtered.length} of {items.length}
          </span>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <Label htmlFor="processed-search">Search</Label>
          <Input
            id="processed-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Text, source, voice…"
          />
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <Label htmlFor="processed-group-by">Group by</Label>
          <FilterSelect
            id="processed-group-by"
            data-testid="processed-group-by"
            value={groupBy}
            onValueChange={(next) => setGroupBy(next as GroupBy)}
            options={[
              { value: "source", label: "Source" },
              { value: "voice", label: "Voice" },
              { value: "day", label: "Day" },
              { value: "none", label: "None" },
            ]}
          />
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">Date</p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["all", "Any"],
                ["today", "Today"],
                ["week", "This week"],
                ["older", "Older"],
              ] as const
            ).map(([value, label]) => (
              <FilterTag
                key={value}
                label={label}
                selected={dateFilter === value}
                onToggle={() => setDateFilter(value)}
              />
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">Kind</p>
          <div className="flex flex-wrap gap-2">
            <FilterTag
              label="Chaptered"
              selected={chapteredOnly}
              onToggle={() => {
                setChapteredOnly((v) => !v)
                if (!chapteredOnly) setFreeTextOnly(false)
              }}
            />
            <FilterTag
              label="Free text"
              selected={freeTextOnly}
              onToggle={() => {
                setFreeTextOnly((v) => !v)
                if (!freeTextOnly) setChapteredOnly(false)
              }}
            />
          </div>
        </div>

        {voiceOptions.length > 0 ? (
          <div className="mt-4 flex flex-col gap-2">
            <p className="text-sm font-medium text-muted-foreground">Voice</p>
            <div className="flex flex-wrap gap-2">
              {voiceOptions.map((id) => (
                <FilterTag
                  key={id}
                  label={voiceNames[id] ?? id}
                  selected={selectedVoices.has(id)}
                  onToggle={() =>
                    setSelectedVoices((prev) => {
                      const next = new Set(prev)
                      if (next.has(id)) next.delete(id)
                      else next.add(id)
                      return next
                    })
                  }
                />
              ))}
            </div>
          </div>
        ) : null}

        {modelOptions.length > 0 ? (
          <div className="mt-4 flex flex-col gap-2">
            <p className="text-sm font-medium text-muted-foreground">Model</p>
            <div className="flex flex-wrap gap-2">
              {modelOptions.map((id) => (
                <FilterTag
                  key={id}
                  label={id}
                  selected={selectedModels.has(id)}
                  onToggle={() =>
                    setSelectedModels((prev) => {
                      const next = new Set(prev)
                      if (next.has(id)) next.delete(id)
                      else next.add(id)
                      return next
                    })
                  }
                />
              ))}
            </div>
          </div>
        ) : null}

        {sourceOptions.length > 0 ? (
          <div className="mt-4 flex flex-col gap-2">
            <p className="text-sm font-medium text-muted-foreground">Source</p>
            <div className="flex flex-wrap gap-2">
              {sourceOptions.map((id) => (
                <FilterTag
                  key={id}
                  label={sourceNameById.get(id) ?? id}
                  selected={selectedSources.has(id)}
                  onToggle={() =>
                    setSelectedSources((prev) => {
                      const next = new Set(prev)
                      if (next.has(id)) next.delete(id)
                      else next.add(id)
                      return next
                    })
                  }
                />
              ))}
            </div>
          </div>
        ) : null}

        {activeFilterCount > 0 ? (
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            onClick={() => {
              setSearch("")
              setSelectedVoices(new Set())
              setSelectedModels(new Set())
              setSelectedSources(new Set())
              setChapteredOnly(false)
              setFreeTextOnly(false)
              setDateFilter("all")
            }}
          >
            Clear filters
          </Button>
        ) : null}

        {playlistError ? (
          <p className="mt-3 text-sm text-destructive">{playlistError}</p>
        ) : null}
      </aside>

      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto pr-3 [scrollbar-gutter:stable]">
        {state !== "connected" && state !== "checking" ? (
          <p className="py-12 text-center text-base text-muted-foreground">
            Connect the local helper to browse processed audio.
          </p>
        ) : loading ? (
          <p className="py-12 text-center text-base text-muted-foreground">
            Loading…
          </p>
        ) : filtered.length === 0 ? (
          <p className="py-12 text-center text-base text-muted-foreground">
            No processed items match these filters.
          </p>
        ) : groupBy === "none" ? (
          <div className="flex flex-col gap-2">
            {filtered.map((item, index) => (
              <ProcessedRow
                key={item.id}
                item={item}
                title={titleFor(item)}
                voiceName={voiceNames[item.voiceId]}
                index={index}
                selected={selectedId === item.id || playing?.id === item.id}
                playlists={playlists}
                onSelect={() => selectItem(item)}
                onAddToPlaylist={(playlistId) =>
                  void onAddToPlaylist(item.id, playlistId)
                }
                onCreatePlaylist={() => void onCreatePlaylist(item.id)}
              />
            ))}
          </div>
        ) : (
          <Accordion
            multiple
            value={openGroups ?? groupKeys}
            onValueChange={setOpenGroups}
          >
            {groups.map((group) => {
              const total = group.items.reduce(
                (sum, item) => sum + (item.durationSeconds ?? 0),
                0
              )
              return (
                <AccordionItem key={group.key} value={group.key}>
                  <AccordionTrigger>
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-3 pr-2">
                      <span className="truncate">{group.label}</span>
                      <span className="shrink-0 text-sm font-normal text-muted-foreground">
                        {group.items.length} · {formatDuration(total)}
                      </span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="flex flex-col gap-2">
                      {group.items.map((item, index) => (
                        <ProcessedRow
                          key={item.id}
                          item={item}
                          title={titleFor(item)}
                          voiceName={voiceNames[item.voiceId]}
                          index={index}
                          selected={
                            selectedId === item.id || playing?.id === item.id
                          }
                          playlists={playlists}
                          onSelect={() => selectItem(item)}
                          onAddToPlaylist={(playlistId) =>
                            void onAddToPlaylist(item.id, playlistId)
                          }
                          onCreatePlaylist={() => void onCreatePlaylist(item.id)}
                        />
                      ))}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              )
            })}
          </Accordion>
        )}
      </div>
    </div>
  )
}

function ProcessedRow({
  item,
  title,
  voiceName,
  index,
  selected,
  playlists,
  onSelect,
  onAddToPlaylist,
  onCreatePlaylist,
}: {
  item: HelperProcessedItem
  title: string
  voiceName?: string
  index: number
  selected: boolean
  playlists: HelperPlaylist[]
  onSelect: () => void
  onAddToPlaylist: (playlistId: string) => void
  onCreatePlaylist: () => void
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...easeInOutTransition, delay: Math.min(index, 12) * 0.02 }}
      className={cn(
        "rounded-xl border px-4 py-3 transition-colors",
        selected
          ? "border-primary bg-muted"
          : "border-border bg-card hover:bg-muted/40"
      )}
    >
      <button
        type="button"
        className="flex w-full flex-col gap-1 text-left"
        data-testid={`processed-row-${item.id}`}
        onClick={onSelect}
      >
        <span className="font-heading text-base font-medium text-foreground">
          {title}
        </span>
        <span className="line-clamp-2 text-sm text-muted-foreground">
          {item.text}
        </span>
        <span className="text-sm text-muted-foreground">
          {voiceName ?? item.voiceId ?? "Voice"} ·{" "}
          {formatDuration(item.durationSeconds)} ·{" "}
          {relativeDayLabel(item.finishedAt)}
        </span>
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <AddToPlaylistSelect
          playlists={playlists}
          onAdd={onAddToPlaylist}
          onCreateNew={onCreatePlaylist}
        />
      </div>
    </motion.div>
  )
}
