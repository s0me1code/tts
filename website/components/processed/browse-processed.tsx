"use client"

import * as React from "react"
import { motion } from "motion/react"

import {
  BrowseFilterAside,
  ViewAsListOnly,
} from "@/components/browse/browse-filter-aside"
import { BrowsePageHeader } from "@/components/browse/browse-page-header"
import { FilterTag } from "@/components/browse/filter-tag"
import { useSetFilterAside } from "@/components/filter-aside"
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
import { FilterSelect } from "@/components/ui/filter-select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useHelperStatus } from "@/hooks/use-helper-status"
import { easeInOutTransition } from "@/lib/animation"
import {
  groupProcessedItems,
  type ProcessedGroupBy,
} from "@/lib/browse-group-by"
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
import { cn } from "@/lib/utils"
import { useBrowseFilterFacets } from "@/stores/browse-filter-facets"

export function BrowseProcessed({
  voiceNames,
}: {
  voiceNames: Record<string, string>
}) {
  const { state } = useHelperStatus()
  const setAside = useSetInsetAside()
  const setFilterAside = useSetFilterAside()
  const facets = useBrowseFilterFacets()
  const { openItem, item: playing, releaseAside, restoreAside } =
    usePinnedPlayer()
  const [items, setItems] = React.useState<HelperProcessedItem[]>([])
  const [playlists, setPlaylists] = React.useState<HelperPlaylist[]>([])
  const [loading, setLoading] = React.useState(true)
  const [search, setSearch] = React.useState("")
  const [filtersOpen, setFiltersOpen] = React.useState(false)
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
  const [groupBy, setGroupBy] = React.useState<ProcessedGroupBy>("source")
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [playlistError, setPlaylistError] = React.useState<string | null>(null)
  const [createForRunId, setCreateForRunId] = React.useState<string | null>(
    null
  )

  const sourceNameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const source of facets.sources) map.set(source.id, source.name)
    return map
  }, [facets.sources])

  const modelNameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const model of facets.models) map.set(model.id, model.name)
    return map
  }, [facets.models])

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

  const groups = React.useMemo(
    () =>
      groupProcessedItems(filtered, groupBy, {
        voiceName: (id) => voiceNames[id] ?? id ?? "Unknown voice",
        modelName: (id) => modelNameById.get(id) ?? id,
        sourceName: (id) =>
          id ? (sourceNameById.get(id) ?? id) : "Free text",
      }),
    [filtered, groupBy, modelNameById, sourceNameById, voiceNames]
  )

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

  function clearFilters() {
    setSearch("")
    setSelectedVoices(new Set())
    setSelectedModels(new Set())
    setSelectedSources(new Set())
    setChapteredOnly(false)
    setFreeTextOnly(false)
    setDateFilter("all")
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

  React.useEffect(() => {
    if (!filtersOpen) {
      setFilterAside(null)
      return
    }
    setFilterAside(
      <BrowseFilterAside
        testId="processed-filters"
        activeCount={activeFilterCount}
        onClear={clearFilters}
        onClose={() => setFiltersOpen(false)}
        filterBy={
          <>
            <div className="flex flex-col gap-2">
              <Label htmlFor="processed-search">Search</Label>
              <Input
                id="processed-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Text, source, voice…"
              />
            </div>
            <div className="flex flex-col gap-2">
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
            <div className="flex flex-col gap-2">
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
            {facets.voices.length > 0 ? (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium text-muted-foreground">
                  Voice
                </p>
                <div className="flex flex-wrap gap-2">
                  {facets.voices.map((voice) => (
                    <FilterTag
                      key={voice.id}
                      label={voice.name}
                      selected={selectedVoices.has(voice.id)}
                      onToggle={() =>
                        setSelectedVoices((prev) => {
                          const next = new Set(prev)
                          if (next.has(voice.id)) next.delete(voice.id)
                          else next.add(voice.id)
                          return next
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            ) : null}
            {facets.models.length > 0 ? (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium text-muted-foreground">
                  Model
                </p>
                <div className="flex flex-wrap gap-2">
                  {facets.models.map((model) => (
                    <FilterTag
                      key={model.id}
                      label={model.name}
                      selected={selectedModels.has(model.id)}
                      onToggle={() =>
                        setSelectedModels((prev) => {
                          const next = new Set(prev)
                          if (next.has(model.id)) next.delete(model.id)
                          else next.add(model.id)
                          return next
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            ) : null}
            {facets.sources.length > 0 ? (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium text-muted-foreground">
                  Source
                </p>
                <div className="flex flex-wrap gap-2">
                  {facets.sources.map((source) => (
                    <FilterTag
                      key={source.id}
                      label={source.name}
                      selected={selectedSources.has(source.id)}
                      onToggle={() =>
                        setSelectedSources((prev) => {
                          const next = new Set(prev)
                          if (next.has(source.id)) next.delete(source.id)
                          else next.add(source.id)
                          return next
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            ) : null}
            {playlistError ? (
              <p className="text-sm text-destructive">{playlistError}</p>
            ) : null}
          </>
        }
        groupBy={
          <div className="flex flex-col gap-2">
            <Label htmlFor="processed-group-by">Group by</Label>
            <FilterSelect
              id="processed-group-by"
              data-testid="processed-group-by"
              value={groupBy}
              onValueChange={(next) => setGroupBy(next as ProcessedGroupBy)}
              options={[
                { value: "source", label: "Source" },
                { value: "voice", label: "Voice" },
                { value: "model", label: "Model" },
                { value: "date", label: "Date" },
                { value: "kind", label: "Kind" },
                { value: "none", label: "None" },
              ]}
            />
          </div>
        }
        viewAs={<ViewAsListOnly />}
      />
    )
    return () => setFilterAside(null)
  }, [
    filtersOpen,
    activeFilterCount,
    search,
    dateFilter,
    chapteredOnly,
    freeTextOnly,
    selectedVoices,
    selectedModels,
    selectedSources,
    facets.voices,
    facets.models,
    facets.sources,
    groupBy,
    playlistError,
    setFilterAside,
  ])

  const countLabel = `${filtered.length} of ${items.length}`

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <BrowsePageHeader
        title="All"
        countLabel={countLabel}
        filterOpen={filtersOpen}
        onFilterClick={() => setFiltersOpen((open) => !open)}
        activeFilterCount={activeFilterCount}
        filterTestId="processed-filter-button"
      />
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
