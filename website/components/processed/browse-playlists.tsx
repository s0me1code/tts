"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon, PlayIcon } from "@hugeicons/core-free-icons"
import { motion } from "motion/react"

import {
  BrowseFilterAside,
  ViewAsListOnly,
} from "@/components/browse/browse-filter-aside"
import { BrowsePageHeader } from "@/components/browse/browse-page-header"
import { useSetFilterAside } from "@/components/filter-aside"
import { useSetInsetAside } from "@/components/inset-aside"
import { usePinnedPlayer } from "@/components/processed/pinned-player"
import { YoutubeExportAside } from "@/components/processed/youtube-export-aside"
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
  groupPlaylists,
  type PlaylistGroupBy,
} from "@/lib/browse-group-by"
import {
  createPlaylist,
  deletePlaylist,
  fetchPlaylistItems,
  fetchPlaylists,
  fetchProcessedItem,
  removeFromPlaylist,
  reorderPlaylistItems,
  updatePlaylist,
  type HelperPlaylist,
  type HelperPlaylistItem,
} from "@/lib/helper"
import { formatDuration, processedItemTitle } from "@/lib/processed-title"
import { cn } from "@/lib/utils"
import { useBrowseFilterFacets } from "@/stores/browse-filter-facets"

type SortMode = "recent" | "name" | "length"

export function BrowsePlaylists({
  voiceNames,
}: {
  voiceNames: Record<string, string>
}) {
  const { state } = useHelperStatus()
  const setAside = useSetInsetAside()
  const setFilterAside = useSetFilterAside()
  const facets = useBrowseFilterFacets()
  const { openItem, item: playing } = usePinnedPlayer()
  const [playlists, setPlaylists] = React.useState<HelperPlaylist[]>([])
  const [loading, setLoading] = React.useState(true)
  const [search, setSearch] = React.useState("")
  const [filtersOpen, setFiltersOpen] = React.useState(false)
  const [emptiness, setEmptiness] = React.useState<"all" | "empty" | "tracks">(
    "all"
  )
  const [sort, setSort] = React.useState<SortMode>("recent")
  const [groupBy, setGroupBy] = React.useState<PlaylistGroupBy>("none")
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [tracks, setTracks] = React.useState<HelperPlaylistItem[]>([])
  const [error, setError] = React.useState<string | null>(null)
  const [newName, setNewName] = React.useState("")
  const [exportMode, setExportMode] = React.useState(false)

  const sourceNameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const source of facets.sources) {
      map.set(source.id, source.name)
    }
    return map
  }, [facets.sources])

  const reload = React.useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    const lists = await fetchPlaylists(undefined, signal)
    if (signal?.aborted) return
    setPlaylists(lists ?? [])
    setLoading(false)
  }, [])

  React.useEffect(() => {
    if (state === "checking") return
    if (state !== "connected") {
      setPlaylists([])
      setLoading(false)
      return
    }
    const controller = new AbortController()
    void reload(controller.signal)
    return () => controller.abort()
  }, [state, reload])

  React.useEffect(() => {
    setExportMode(false)
  }, [selectedId])

  React.useEffect(() => {
    if (!selectedId || state !== "connected") {
      setTracks([])
      return
    }
    const controller = new AbortController()
    void fetchPlaylistItems(selectedId, undefined, controller.signal).then(
      (items) => {
        if (!controller.signal.aborted) setTracks(items ?? [])
      }
    )
    return () => controller.abort()
  }, [selectedId, state])

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = playlists.filter((playlist) => {
      if (q && !playlist.name.toLowerCase().includes(q)) return false
      if (emptiness === "empty" && playlist.trackCount > 0) return false
      if (emptiness === "tracks" && playlist.trackCount === 0) return false
      return true
    })
    list = [...list]
    if (sort === "name") {
      list.sort((a, b) => a.name.localeCompare(b.name))
    } else if (sort === "length") {
      list.sort(
        (a, b) => b.totalDurationSeconds - a.totalDurationSeconds
      )
    } else {
      list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    }
    return list
  }, [playlists, search, emptiness, sort])

  const selected = filtered.find((p) => p.id === selectedId) ?? null
  const groups = React.useMemo(
    () => groupPlaylists(filtered, groupBy),
    [filtered, groupBy]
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
  React.useEffect(() => {
    setOpenGroups(groupKeys)
  }, [groupKeys])

  const activeFilterCount =
    (search.trim() ? 1 : 0) + (emptiness !== "all" ? 1 : 0)

  function trackTitle(track: HelperPlaylistItem): string {
    return processedItemTitle(
      {
        id: track.runId,
        text: track.text,
        voiceId: track.voiceId,
        modelId: track.modelId,
        audioPath: "x",
        timelinePath: null,
        finishedAt: track.finishedAt,
        wordCount: track.wordCount,
        durationSeconds: track.durationSeconds,
        computeBackend: null,
        deviceName: null,
        sourceId: track.sourceId,
        savedPickId: null,
        chapter: track.chapter,
      },
      {
        sourceName: track.sourceId
          ? sourceNameById.get(track.sourceId)
          : null,
        voiceName: voiceNames[track.voiceId],
      }
    )
  }

  async function playTrack(track: HelperPlaylistItem, all = false) {
    const loaded = await fetchProcessedItem(track.runId)
    if (!loaded) {
      setError("Could not load track")
      return
    }
    const queue = all
      ? tracks.map((entry) => ({
          id: entry.runId,
          title: trackTitle(entry),
        }))
      : []
    openItem(loaded, trackTitle(track), queue)
  }

  const playingRef = React.useRef(playing)
  playingRef.current = playing

  React.useEffect(() => {
    if (!filtersOpen) {
      setFilterAside(null)
      return
    }
    setFilterAside(
      <BrowseFilterAside
        testId="playlist-filters"
        activeCount={activeFilterCount}
        onClear={() => {
          setSearch("")
          setEmptiness("all")
        }}
        onClose={() => setFiltersOpen(false)}
        filterBy={
          <>
            <div className="flex flex-col gap-2">
              <Label htmlFor="playlist-search">Search</Label>
              <Input
                id="playlist-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Name…"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="playlist-emptiness">Tracks</Label>
              <FilterSelect
                id="playlist-emptiness"
                value={emptiness}
                onValueChange={(next) =>
                  setEmptiness(next as typeof emptiness)
                }
                options={[
                  { value: "all", label: "Any" },
                  { value: "tracks", label: "Has tracks" },
                  { value: "empty", label: "Empty" },
                ]}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="playlist-sort">Sort</Label>
              <FilterSelect
                id="playlist-sort"
                value={sort}
                onValueChange={(next) => setSort(next as SortMode)}
                options={[
                  { value: "recent", label: "Recent" },
                  { value: "name", label: "Name" },
                  { value: "length", label: "Length" },
                ]}
              />
            </div>
          </>
        }
        groupBy={
          <div className="flex flex-col gap-2">
            <Label htmlFor="playlist-group-by">Group by</Label>
            <FilterSelect
              id="playlist-group-by"
              data-testid="playlist-group-by"
              value={groupBy}
              onValueChange={(next) => setGroupBy(next as PlaylistGroupBy)}
              options={[
                { value: "none", label: "None" },
                { value: "tracks", label: "Tracks" },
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
    emptiness,
    sort,
    groupBy,
    setFilterAside,
  ])

  React.useEffect(() => {
    // Reader owns the inset aside while a track is open.
    if (playing) return

    if (!selected) {
      setExportMode(false)
      setAside(
        <PlaylistEditorAside
          playlist={null}
          tracks={[]}
          error={error}
          newName={newName}
          onNewName={setNewName}
          onCreate={async () => {
            if (!newName.trim()) return
            const created = await createPlaylist(newName.trim())
            if (!created.ok) {
              setError(created.error)
              return
            }
            setNewName("")
            setSelectedId(created.playlist.id)
            void reload()
          }}
          onClose={() => setSelectedId(null)}
          voiceNames={voiceNames}
          sourceNameById={sourceNameById}
          onRename={async () => undefined}
          onDelete={async () => undefined}
          onRemoveTrack={async () => undefined}
          onMoveTrack={async () => undefined}
          onPlayTrack={async () => undefined}
          onPlayAll={async () => undefined}
          onExport={() => undefined}
          playingId={null}
        />
      )
      return () => {
        if (!playingRef.current) setAside(null)
      }
    }

    if (exportMode) {
      setAside(
        <YoutubeExportAside
          playlist={selected}
          tracks={tracks}
          voiceNames={voiceNames}
          sourceNameById={sourceNameById}
          onClose={() => setExportMode(false)}
        />,
        { width: "wide" }
      )
      return () => {
        if (!playingRef.current) setAside(null)
      }
    }

    setAside(
      <PlaylistEditorAside
        playlist={selected}
        tracks={tracks}
        error={error}
        newName={newName}
        onNewName={setNewName}
        onCreate={async () => undefined}
        onClose={() => setSelectedId(null)}
        voiceNames={voiceNames}
        sourceNameById={sourceNameById}
        playingId={null}
        onExport={() => setExportMode(true)}
        onRename={async (name) => {
          const result = await updatePlaylist(selected.id, name)
          if (!result.ok) setError(result.error)
          else void reload()
        }}
        onDelete={async () => {
          const result = await deletePlaylist(selected.id)
          if (!result.ok) setError(result.error)
          else {
            setSelectedId(null)
            void reload()
          }
        }}
        onRemoveTrack={async (runId) => {
          const result = await removeFromPlaylist(selected.id, runId)
          if (!result.ok) setError(result.error)
          else {
            setTracks((prev) => prev.filter((t) => t.runId !== runId))
            void reload()
          }
        }}
        onMoveTrack={async (runId, direction) => {
          const ids = tracks.map((t) => t.runId)
          const index = ids.indexOf(runId)
          const swapWith = index + direction
          if (index < 0 || swapWith < 0 || swapWith >= ids.length) return
          ;[ids[index], ids[swapWith]] = [ids[swapWith]!, ids[index]!]
          const result = await reorderPlaylistItems(selected.id, ids)
          if (!result.ok) setError(result.error)
          else setTracks(result.items)
        }}
        onPlayTrack={(track) => void playTrack(track, false)}
        onPlayAll={() => {
          const first = tracks[0]
          if (first) void playTrack(first, true)
        }}
      />
    )

    return () => {
      if (!playingRef.current) setAside(null)
    }
  }, [
    selected,
    tracks,
    error,
    newName,
    setAside,
    voiceNames,
    sourceNameById,
    playing,
    reload,
    exportMode,
  ])

  function renderPlaylistCard(playlist: HelperPlaylist, index: number) {
    return (
      <motion.button
        key={playlist.id}
        type="button"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          ...easeInOutTransition,
          delay: Math.min(index, 12) * 0.02,
        }}
        data-testid={`playlist-card-${playlist.id}`}
        onClick={() => setSelectedId(playlist.id)}
        className={cn(
          "flex min-h-28 flex-col justify-between rounded-xl border px-4 py-4 text-left transition-colors",
          selectedId === playlist.id
            ? "border-primary bg-muted"
            : "border-border bg-card hover:bg-muted/40"
        )}
      >
        <span className="font-heading text-base font-medium text-foreground">
          {playlist.name}
        </span>
        <span className="text-sm text-muted-foreground">
          {playlist.trackCount} tracks ·{" "}
          {formatDuration(playlist.totalDurationSeconds)}
        </span>
      </motion.button>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <BrowsePageHeader
        title="Playlists"
        countLabel={`${filtered.length}`}
        filterOpen={filtersOpen}
        onFilterClick={() => setFiltersOpen((open) => !open)}
        activeFilterCount={activeFilterCount}
        filterTestId="playlist-filter-button"
      />
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto pr-3 [scrollbar-gutter:stable]">
        {state !== "connected" && state !== "checking" ? (
          <p className="py-12 text-center text-base text-muted-foreground">
            Connect the local helper to manage playlists.
          </p>
        ) : loading ? (
          <p className="py-12 text-center text-base text-muted-foreground">
            Loading…
          </p>
        ) : groupBy === "none" ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <button
              type="button"
              className="flex min-h-28 flex-col justify-center rounded-xl border border-dashed border-border px-4 py-4 text-left hover:bg-muted/40"
              data-testid="playlist-new-card"
              onClick={() => setSelectedId(null)}
            >
              <span className="font-heading text-base font-medium">
                New playlist
              </span>
              <span className="text-sm text-muted-foreground">
                Create in the aside
              </span>
            </button>
            {filtered.map((playlist, index) =>
              renderPlaylistCard(playlist, index)
            )}
          </div>
        ) : (
          <Accordion
            multiple
            value={openGroups ?? groupKeys}
            onValueChange={setOpenGroups}
          >
            <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <button
                type="button"
                className="flex min-h-28 flex-col justify-center rounded-xl border border-dashed border-border px-4 py-4 text-left hover:bg-muted/40"
                data-testid="playlist-new-card"
                onClick={() => setSelectedId(null)}
              >
                <span className="font-heading text-base font-medium">
                  New playlist
                </span>
                <span className="text-sm text-muted-foreground">
                  Create in the aside
                </span>
              </button>
            </div>
            {groups.map((group) => (
              <AccordionItem key={group.key} value={group.key}>
                <AccordionTrigger>
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-3 pr-2">
                    <span className="truncate">{group.label}</span>
                    <span className="shrink-0 text-sm font-normal text-muted-foreground">
                      {group.items.length}
                    </span>
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {group.items.map((playlist, index) =>
                      renderPlaylistCard(playlist, index)
                    )}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>
    </div>
  )
}

function PlaylistEditorAside({
  playlist,
  tracks,
  error,
  newName,
  onNewName,
  onCreate,
  onClose,
  onRename,
  onDelete,
  onRemoveTrack,
  onMoveTrack,
  onPlayTrack,
  onPlayAll,
  onExport,
  playingId,
  voiceNames,
  sourceNameById,
}: {
  playlist: HelperPlaylist | null
  tracks: HelperPlaylistItem[]
  error: string | null
  newName: string
  onNewName: (value: string) => void
  onCreate: () => Promise<void>
  onClose: () => void
  onRename: (name: string) => Promise<void>
  onDelete: () => Promise<void>
  onRemoveTrack: (runId: string) => Promise<void>
  onMoveTrack: (runId: string, direction: -1 | 1) => Promise<void>
  onPlayTrack: (track: HelperPlaylistItem) => void
  onPlayAll: () => void
  onExport: () => void
  playingId: string | null
  voiceNames: Record<string, string>
  sourceNameById: Map<string, string>
}) {
  const [rename, setRename] = React.useState(playlist?.name ?? "")
  React.useEffect(() => {
    setRename(playlist?.name ?? "")
  }, [playlist?.id, playlist?.name])

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="playlist-editor">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="font-heading text-base font-medium">
          {playlist ? "Playlist" : "New playlist"}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close"
          onClick={onClose}
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {!playlist ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              void onCreate()
            }}
          >
            <Label htmlFor="new-playlist-name">Name</Label>
            <Input
              id="new-playlist-name"
              value={newName}
              onChange={(event) => onNewName(event.target.value)}
              placeholder="Morning queue"
              required
            />
            <Button type="submit">Create</Button>
          </form>
        ) : (
          <>
            <form
              className="flex flex-col gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                void onRename(rename)
              }}
            >
              <Label htmlFor="rename-playlist">Name</Label>
              <Input
                id="rename-playlist"
                value={rename}
                onChange={(event) => setRename(event.target.value)}
              />
              <Button type="submit" variant="outline" size="sm">
                Save name
              </Button>
            </form>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={tracks.length === 0}
                onClick={onPlayAll}
                data-testid="playlist-play-all"
              >
                Play all
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={tracks.length === 0}
                onClick={onExport}
                data-testid="playlist-export-youtube"
              >
                Export to YouTube
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => void onDelete()}
              >
                Delete
              </Button>
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium text-muted-foreground">
                Tracks ({tracks.length})
              </p>
              {tracks.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Add items from All.
                </p>
              ) : (
                tracks.map((track, index) => {
                  const title = processedItemTitle(
                    {
                      id: track.runId,
                      text: track.text,
                      voiceId: track.voiceId,
                      modelId: track.modelId,
                      audioPath: "x",
                      timelinePath: null,
                      finishedAt: track.finishedAt,
                      wordCount: track.wordCount,
                      durationSeconds: track.durationSeconds,
                      computeBackend: null,
                      deviceName: null,
                      sourceId: track.sourceId,
                      savedPickId: null,
                      chapter: track.chapter,
                    },
                    {
                      sourceName: track.sourceId
                        ? sourceNameById.get(track.sourceId)
                        : null,
                      voiceName: voiceNames[track.voiceId],
                    }
                  )
                  return (
                    <div
                      key={track.runId}
                      className={cn(
                        "rounded-lg border px-3 py-2",
                        playingId === track.runId
                          ? "border-primary bg-muted"
                          : "border-border"
                      )}
                    >
                      <p className="text-sm font-medium">{title}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDuration(track.durationSeconds)}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="outline"
                          aria-label="Play track"
                          onClick={() => onPlayTrack(track)}
                        >
                          <HugeiconsIcon icon={PlayIcon} strokeWidth={2} />
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={index === 0}
                          onClick={() => void onMoveTrack(track.runId, -1)}
                        >
                          Up
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={index === tracks.length - 1}
                          onClick={() => void onMoveTrack(track.runId, 1)}
                        >
                          Down
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="destructive"
                          onClick={() => void onRemoveTrack(track.runId)}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </>
        )}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </div>
    </div>
  )
}
