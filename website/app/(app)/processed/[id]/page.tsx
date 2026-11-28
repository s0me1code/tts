"use client"

import * as React from "react"
import { useParams, useRouter } from "next/navigation"

import { useSetBreadcrumbPage } from "@/components/breadcrumb-page"
import { useSetInsetAside } from "@/components/inset-aside"
import { AddToPlaylistSelect } from "@/components/processed/add-to-playlist-select"
import { NewPlaylistAside } from "@/components/processed/new-playlist-aside"
import { useProcessedPlayer } from "@/components/processed/pinned-player"
import { ProcessedReader } from "@/components/processed/reader"
import { Button } from "@/components/ui/button"
import { useHelperStatus } from "@/hooks/use-helper-status"
import {
  addToPlaylist,
  deleteProcessed,
  fetchPlaylists,
  type HelperPlaylist,
  type HelperProcessedItem,
} from "@/lib/helper"
import { processedItemTitle } from "@/lib/processed-title"
import { listSources } from "@/lib/sources/registry"
import { loadUserSources } from "@/lib/sources/storage"

export default function ProcessedDetailPage() {
  const params = useParams<{ id: string }>()
  const runId = params.id
  const router = useRouter()
  const { state } = useHelperStatus()
  const setAside = useSetInsetAside()
  const {
    item,
    title,
    dualPair,
    ensureDetailItem,
    close,
  } = useProcessedPlayer()
  const [playlists, setPlaylists] = React.useState<HelperPlaylist[]>([])
  const [error, setError] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [creatingPlaylist, setCreatingPlaylist] = React.useState(false)

  const sourceNameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const source of listSources(loadUserSources())) {
      map.set(source.id, source.name)
    }
    return map
  }, [])

  const titleFor = React.useCallback(
    (entry: HelperProcessedItem) =>
      processedItemTitle(entry, {
        sourceName: entry.sourceId
          ? sourceNameById.get(entry.sourceId)
          : null,
      }),
    [sourceNameById]
  )

  const dualActive =
    dualPair != null &&
    (dualPair.primary.id === runId || dualPair.secondary.id === runId)

  const detailItem = dualActive
    ? dualPair.primary.id === runId
      ? dualPair.primary
      : dualPair.secondary
    : item?.id === runId
      ? item
      : null

  const crumbTitle = dualActive
    ? dualPair.primaryTitle
    : detailItem
      ? title || titleFor(detailItem)
      : null
  useSetBreadcrumbPage(crumbTitle)

  React.useEffect(() => {
    if (state !== "connected" || !runId) return
    if (dualActive) {
      setLoading(false)
      void fetchPlaylists().then((lists) => setPlaylists(lists ?? []))
      return
    }
    let cancelled = false
    if (item?.id !== runId) setLoading(true)
    else setLoading(false)
    void Promise.all([
      ensureDetailItem(runId, titleFor),
      fetchPlaylists(),
    ]).then(([loaded, lists]) => {
      if (cancelled) return
      setPlaylists(lists ?? [])
      if (!loaded) setError("Processed item not found")
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
    // intentionally omit `item` — only react to route/helper, reuse via ensureDetailItem
    // eslint-disable-next-line react-hooks/exhaustive-deps -- item read once for reuse flash
  }, [runId, state, ensureDetailItem, titleFor, dualActive])

  React.useEffect(() => {
    if (!creatingPlaylist || !detailItem || detailItem.id !== runId) return
    const trackId = detailItem.id
    setAside(
      <NewPlaylistAside
        onClose={() => setCreatingPlaylist(false)}
        onCreated={async (playlist) => {
          const result = await addToPlaylist(playlist.id, trackId)
          if (!result.ok) setError(result.error)
          else {
            const lists = await fetchPlaylists()
            setPlaylists(lists ?? [])
          }
          setCreatingPlaylist(false)
        }}
      />
    )
    return () => setAside(null)
  }, [creatingPlaylist, detailItem, runId, setAside])

  if (state !== "connected" && state !== "checking") {
    return (
      <p className="text-base text-muted-foreground">
        Connect the local helper to open this item.
      </p>
    )
  }

  if (!detailItem) {
    return (
      <p className="text-base text-muted-foreground">
        {error ?? (loading ? "Loading…" : "Processed item not found")}
      </p>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
      <div className="min-h-[28rem] flex-1">
        <ProcessedReader
          layout="page"
          showOpenDetail={false}
        />
      </div>

      {!dualActive ? (
        <section className="rounded-xl border border-border p-4">
          <h2 className="font-heading text-base font-medium">Details</h2>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Model</dt>
              <dd>{detailItem.modelId || "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Voice id</dt>
              <dd>{detailItem.voiceId || "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Words</dt>
              <dd>{detailItem.wordCount}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Device</dt>
              <dd>
                {detailItem.deviceName ?? "—"}
                {detailItem.computeBackend
                  ? ` (${detailItem.computeBackend})`
                  : ""}
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex flex-wrap gap-2">
            <AddToPlaylistSelect
              playlists={playlists}
              size="default"
              onAdd={(playlistId) => {
                void addToPlaylist(playlistId, detailItem.id).then((result) => {
                  if (!result.ok) setError(result.error)
                })
              }}
              onCreateNew={() => {
                setError(null)
                setCreatingPlaylist(true)
              }}
            />
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                void deleteProcessed(detailItem.id).then((result) => {
                  if (!result.ok) setError(result.error)
                  else {
                    close()
                    router.push("/processed")
                  }
                })
              }}
            >
              Delete
            </Button>
          </div>
          {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
        </section>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              close()
              router.push("/processed/dual-reader")
            }}
          >
            Back to Dual-reader
          </Button>
        </div>
      )}
    </div>
  )
}
