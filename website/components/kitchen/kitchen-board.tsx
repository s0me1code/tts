"use client"

import * as React from "react"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  AiAudioIcon,
  LinkSquare01Icon,
  PauseIcon,
  PlayIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons"

import { SourceEditorAside } from "@/components/browse/source-editor-aside"
import { useSetInsetAside } from "@/components/inset-aside"
import { KitchenAddChooserAside } from "@/components/kitchen/kitchen-add-chooser-aside"
import { KitchenMiniPlayer } from "@/components/kitchen/kitchen-mini-player"
import { SavedPickAside } from "@/components/kitchen/saved-pick-aside"
import { NewPlaylistAside } from "@/components/processed/new-playlist-aside"
import { useProcessedPlayer } from "@/components/processed/pinned-player"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useHelperStatus } from "@/hooks/use-helper-status"
import {
  samplePlayerKey,
  useVoiceSamplePlayer,
} from "@/hooks/use-voice-sample-player"
import type { VoiceCard, VoiceInstallInfo, VoiceSampleKind } from "@/db/voice-types"
import {
  createHelperJob,
  fetchHardware,
  fetchInstalledModels,
  fetchJobs,
  fetchPlaylists,
  fetchProcessed,
  formatModelSize,
  helperFetchChapter,
  helperProcessedAudioUrl,
  installHelperModel,
  pauseHelperJobs,
  resumeHelperJobs,
  stopHelperJob,
  type HardwareSnapshot,
  type HelperJob,
  type HelperPlaylist,
  type HelperProcessedItem,
} from "@/lib/helper"
import {
  loadKitchenSession,
  saveKitchenSession,
  type KitchenSourceMode,
} from "@/lib/kitchen-session"
import { processedItemTitle } from "@/lib/processed-title"
import {
  bumpSavedPickChapter,
  listSavedPicksWithSites,
  listSources,
  loadSavedPicks,
  loadUserSources,
  saveSavedPicks,
  saveUserSources,
  type ContentSource,
  type SavedPick,
} from "@/lib/sources"
import { cn } from "@/lib/utils"

const NONE_PLAYLIST = "__none__"
const NEW_PLAYLIST = "__new__"
const ALL_VOICES = "__all__"
const GENDER_TAGS = ["Female", "Male"] as const

type KitchenCollection = {
  id: string
  name: string
  isFavorites: boolean
}

function voiceGender(voice: VoiceCard): string | null {
  return (
    voice.tags.find((t) =>
      GENDER_TAGS.includes(t as (typeof GENDER_TAGS)[number])
    ) ?? null
  )
}

function voiceLanguage(voice: VoiceCard): string | null {
  return (
    voice.tags.find(
      (t) => !GENDER_TAGS.includes(t as (typeof GENDER_TAGS)[number])
    ) ?? null
  )
}

function sampleKindFor(voice: VoiceCard): VoiceSampleKind | null {
  if (voice.hasProcessedSample) return "processed"
  if (voice.hasOriginalSample) return "original"
  return null
}

type AsideMode =
  | { kind: "chooser" }
  | { kind: "pick"; sourceId: string }
  | { kind: "new-source" }
  | { kind: "new-playlist" }
  | null

function SectionHeading({
  children,
  href,
  onClick,
  testId,
}: {
  children: React.ReactNode
  href?: string
  onClick?: () => void
  testId: string
}) {
  const className =
    "inline-flex items-center gap-1 font-heading text-sm font-medium text-foreground underline-offset-4 hover:underline"

  const label = (
    <>
      <span>{children}</span>
      <HugeiconsIcon
        icon={LinkSquare01Icon}
        strokeWidth={2}
        className="size-3.5 text-muted-foreground"
        aria-hidden
      />
    </>
  )

  if (href) {
    return (
      <Link href={href} className={className} data-testid={testId}>
        {label}
      </Link>
    )
  }

  return (
    <button
      type="button"
      className={cn(className, "text-left")}
      data-testid={testId}
      onClick={onClick}
    >
      {label}
    </button>
  )
}

export function KitchenBoard({
  voices,
  installByVoiceId,
  collections,
  membershipByVoiceId,
}: {
  voices: VoiceCard[]
  installByVoiceId: Record<string, VoiceInstallInfo>
  collections: KitchenCollection[]
  membershipByVoiceId: Record<string, string[]>
}) {
  const { state } = useHelperStatus()
  const samplePlayer = useVoiceSamplePlayer(state === "connected")
  const setAside = useSetInsetAside()
  const { openItem, releaseAside, restoreAside } = useProcessedPlayer()
  const [installedModelIds, setInstalledModelIds] = React.useState<Set<string>>(
    () => new Set()
  )
  const [modelsLoading, setModelsLoading] = React.useState(true)
  const [selectedVoiceId, setSelectedVoiceId] = React.useState<string | null>(
    null
  )
  const [selectedCollectionId, setSelectedCollectionId] = React.useState<
    string | null
  >(null)
  const [sourceMode, setSourceMode] = React.useState<KitchenSourceMode>("paste")
  const [text, setText] = React.useState("")
  const [userSources, setUserSources] = React.useState<ContentSource[]>([])
  const [savedPicks, setSavedPicks] = React.useState<SavedPick[]>([])
  const [playlists, setPlaylists] = React.useState<HelperPlaylist[]>([])
  const [hydrated, setHydrated] = React.useState(false)
  const [selectedPickId, setSelectedPickId] = React.useState<string | null>(
    null
  )
  const [selectedPlaylistId, setSelectedPlaylistId] = React.useState<
    string | null
  >(null)
  const [fromOpen, setFromOpen] = React.useState(false)
  const [fromFilter, setFromFilter] = React.useState("")
  const [chapterFrom, setChapterFrom] = React.useState(1)
  const [chapterTo, setChapterTo] = React.useState(1)
  const [asideMode, setAsideMode] = React.useState<AsideMode>(null)
  const [submitError, setSubmitError] = React.useState<string | null>(null)
  const [jobs, setJobs] = React.useState<HelperJob[]>([])
  const [queuePaused, setQueuePaused] = React.useState(false)
  const [processed, setProcessed] = React.useState<HelperProcessedItem[]>([])
  const [playingId, setPlayingId] = React.useState<string | null>(null)
  const [hardware, setHardware] = React.useState<HardwareSnapshot | null>(null)
  const [installing, setInstalling] = React.useState(false)
  const [batching, setBatching] = React.useState(false)
  const [fetchPreview, setFetchPreview] = React.useState<{
    chapter: number
    title: string
    text: string
  } | null>(null)
  const [previewing, setPreviewing] = React.useState(false)

  const selectedVoice = voices.find((v) => v.id === selectedVoiceId) ?? null
  const installInfo = selectedVoice
    ? (installByVoiceId[selectedVoice.id] ?? null)
    : null
  const modelInstalled = selectedVoice
    ? installedModelIds.has(selectedVoice.modelId)
    : false

  const sources = React.useMemo(() => listSources(userSources), [userSources])
  const sourceNameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const source of sources) map.set(source.id, source.name)
    return map
  }, [sources])
  const picksWithSites = React.useMemo(
    () => listSavedPicksWithSites(savedPicks, sources),
    [savedPicks, sources]
  )
  const selectedPick =
    picksWithSites.find((p) => p.id === selectedPickId) ?? null
  const selectedPickSite = selectedPick
    ? (sources.find((s) => s.id === selectedPick.sourceId) ?? null)
    : null

  const filteredPicks = React.useMemo(() => {
    const q = fromFilter.trim().toLowerCase()
    if (!q) return picksWithSites
    return picksWithSites.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.siteName.toLowerCase().includes(q) ||
        p.novelKey.toLowerCase().includes(q)
    )
  }, [fromFilter, picksWithSites])

  const installedVoices = React.useMemo(() => {
    if (modelsLoading || state !== "connected") return []
    return voices.filter((v) => installedModelIds.has(v.modelId))
  }, [voices, installedModelIds, modelsLoading, state])

  const usableVoices = React.useMemo(() => {
    if (!selectedCollectionId) return installedVoices
    return installedVoices.filter((v) =>
      (membershipByVoiceId[v.id] ?? []).includes(selectedCollectionId)
    )
  }, [installedVoices, membershipByVoiceId, selectedCollectionId])

  const collectionSelectValue = selectedCollectionId ?? ALL_VOICES
  const collectionSelectLabel =
    collections.find((c) => c.id === selectedCollectionId)?.name ?? "All voices"

  React.useEffect(() => {
    const session = loadKitchenSession()
    const picks = loadSavedPicks()
    setUserSources(loadUserSources())
    setSavedPicks(picks)
    setSourceMode(session.sourceMode)

    const voiceOk =
      session.selectedVoiceId != null &&
      voices.some((v) => v.id === session.selectedVoiceId)
    setSelectedVoiceId(voiceOk ? session.selectedVoiceId : null)

    const collectionOk =
      session.selectedCollectionId != null &&
      collections.some((c) => c.id === session.selectedCollectionId)
    setSelectedCollectionId(
      collectionOk ? session.selectedCollectionId : null
    )

    const pickOk =
      session.selectedPickId != null &&
      picks.some((p) => p.id === session.selectedPickId)
    setSelectedPickId(pickOk ? session.selectedPickId : null)

    setSelectedPlaylistId(session.selectedPlaylistId)
    setHydrated(true)
    // Resume once on mount; later changes persist via saveKitchenSession.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional mount hydrate
  }, [])

  // Drop a restored voice if the catalog no longer contains it.
  React.useEffect(() => {
    if (!hydrated || !selectedVoiceId) return
    if (!voices.some((v) => v.id === selectedVoiceId)) {
      setSelectedVoiceId(null)
    }
  }, [hydrated, voices, selectedVoiceId])

  // Drop a restored collection if it no longer exists.
  React.useEffect(() => {
    if (!hydrated || !selectedCollectionId) return
    if (!collections.some((c) => c.id === selectedCollectionId)) {
      setSelectedCollectionId(null)
    }
  }, [hydrated, collections, selectedCollectionId])

  // Drop a restored pick if the user removed it.
  React.useEffect(() => {
    if (!hydrated || !selectedPickId) return
    if (!savedPicks.some((p) => p.id === selectedPickId)) {
      setSelectedPickId(null)
    }
  }, [hydrated, savedPicks, selectedPickId])

  // Drop a restored playlist if the helper no longer has it.
  React.useEffect(() => {
    if (!hydrated || !selectedPlaylistId) return
    if (playlists.length === 0) return
    if (!playlists.some((p) => p.id === selectedPlaylistId)) {
      setSelectedPlaylistId(null)
    }
  }, [hydrated, playlists, selectedPlaylistId])

  React.useEffect(() => {
    if (!hydrated) return
    saveKitchenSession({
      selectedVoiceId,
      selectedCollectionId,
      sourceMode,
      selectedPickId,
      selectedPlaylistId,
    })
  }, [
    hydrated,
    selectedVoiceId,
    selectedCollectionId,
    sourceMode,
    selectedPickId,
    selectedPlaylistId,
  ])

  React.useEffect(() => {
    if (!selectedPick) return
    const next = Math.max(1, selectedPick.lastChapter + 1)
    setChapterFrom(next)
    setChapterTo(next)
  }, [selectedPick?.id, selectedPick?.lastChapter])

  const persistPicks = React.useCallback(
    (updater: (prev: SavedPick[]) => SavedPick[]) => {
      setSavedPicks((prev) => {
        const next = updater(prev)
        saveSavedPicks(next)
        return next
      })
    },
    []
  )

  const persistSources = React.useCallback(
    (updater: (prev: ContentSource[]) => ContentSource[]) => {
      setUserSources((prev) => {
        const next = updater(prev)
        saveUserSources(next)
        return next
      })
    },
    []
  )

  const pickSiteForAside = React.useMemo(() => {
    if (asideMode?.kind !== "pick") return null
    return sources.find((s) => s.id === asideMode.sourceId) ?? null
  }, [asideMode, sources])

  React.useEffect(() => {
    if (!asideMode) {
      setAside(null)
      restoreAside()
      return
    }

    releaseAside()

    if (asideMode.kind === "chooser") {
      setAside(
        <KitchenAddChooserAside
          sites={sources}
          onClose={() => setAsideMode(null)}
          onChoosePick={(site) =>
            setAsideMode({ kind: "pick", sourceId: site.id })
          }
          onChooseNewSource={() => setAsideMode({ kind: "new-source" })}
        />
      )
      return () => setAside(null)
    }

    if (asideMode.kind === "pick") {
      if (!pickSiteForAside) {
        setAside(null)
        return
      }
      setAside(
        <SavedPickAside
          key={pickSiteForAside.id}
          site={pickSiteForAside}
          onClose={() => setAsideMode(null)}
          onSaved={(pick) => {
            persistPicks((prev) => [
              ...prev.filter((p) => p.id !== pick.id),
              pick,
            ])
            setSelectedPickId(pick.id)
            setSourceMode("source")
            setAsideMode(null)
            setFromOpen(false)
          }}
        />
      )
      return () => setAside(null)
    }

    if (asideMode.kind === "new-source") {
      setAside(
        <SourceEditorAside
          key="kitchen-add-source"
          editing={null}
          onClose={() => setAsideMode(null)}
          onSave={(source) => {
            persistSources((prev) => [
              ...prev.filter((s) => s.id !== source.id),
              source,
            ])
            setAsideMode(null)
          }}
        />
      )
      return () => setAside(null)
    }

    if (asideMode.kind === "new-playlist") {
      setAside(
        <NewPlaylistAside
          onClose={() => setAsideMode(null)}
          onCreated={(playlist) => {
            setPlaylists((prev) => [
              playlist,
              ...prev.filter((p) => p.id !== playlist.id),
            ])
            setSelectedPlaylistId(playlist.id)
            setAsideMode(null)
          }}
        />
      )
      return () => setAside(null)
    }

    return () => setAside(null)
  }, [
    asideMode,
    sources,
    pickSiteForAside,
    persistPicks,
    persistSources,
    setAside,
    releaseAside,
    restoreAside,
  ])

  React.useEffect(() => {
    let cancelled = false
    const controller = new AbortController()

    async function refresh() {
      if (state === "checking") {
        setModelsLoading(true)
        return
      }
      if (state !== "connected") {
        setInstalledModelIds(new Set())
        setHardware(null)
        setJobs([])
        setQueuePaused(false)
        setProcessed([])
        setPlaylists([])
        setModelsLoading(false)
        return
      }
      const [installed, hw, jobSnap, processedList, playlistList] =
        await Promise.all([
          fetchInstalledModels(undefined, controller.signal),
          fetchHardware(undefined, controller.signal),
          fetchJobs(undefined, controller.signal),
          fetchProcessed(undefined, controller.signal),
          fetchPlaylists(undefined, controller.signal),
        ])
      if (cancelled) return
      setInstalledModelIds(new Set((installed ?? []).map((m) => m.modelId)))
      setHardware(hw)
      setJobs(jobSnap?.jobs ?? [])
      setQueuePaused(jobSnap?.paused ?? false)
      setProcessed(processedList ?? [])
      setPlaylists(playlistList ?? [])
      setModelsLoading(false)

      // Bump Saved pick progress from succeeded tagged runs.
      if (processedList?.length) {
        setSavedPicks((prev) => {
          let changed = false
          let next = prev
          for (const item of processedList) {
            if (!item.savedPickId || item.chapter == null) continue
            const idx = next.findIndex((p) => p.id === item.savedPickId)
            if (idx < 0) continue
            const bumped = bumpSavedPickChapter(next[idx]!, item.chapter)
            if (bumped.lastChapter === next[idx]!.lastChapter) continue
            if (!changed) {
              next = [...next]
              changed = true
            }
            next[idx] = bumped
          }
          if (!changed) return prev
          saveSavedPicks(next)
          return next
        })
      }
    }

    void refresh()
    const id = window.setInterval(() => void refresh(), 2000)
    return () => {
      cancelled = true
      controller.abort()
      window.clearInterval(id)
    }
  }, [state])

  async function onInstallModel() {
    if (!selectedVoice) return
    setInstalling(true)
    const result = await installHelperModel(selectedVoice.modelId)
    setInstalling(false)
    if (result.ok) {
      setInstalledModelIds((prev) => new Set(prev).add(selectedVoice.modelId))
    } else {
      setSubmitError(result.error)
    }
  }

  function voiceReadyError(): string | null {
    if (!selectedVoice) return "Select a voice first."
    if (!modelInstalled) return "Install the voice model before processing."
    if (state !== "connected")
      return "Connect the local helper to process text."
    return null
  }

  async function onSubmitPaste() {
    setSubmitError(null)
    const ready = voiceReadyError()
    if (ready) {
      setSubmitError(ready)
      return
    }
    if (!text.trim()) {
      setSubmitError("Paste some text to process.")
      return
    }
    const result = await createHelperJob({
      text: text.trim(),
      voiceId: selectedVoice!.id,
      engineVoiceId: selectedVoice!.engineVoiceId,
      modelId: selectedVoice!.modelId,
      playlistId: selectedPlaylistId,
    })
    if (!result.ok) {
      setSubmitError(result.error)
      return
    }
    setJobs((prev) => [
      result.job,
      ...prev.filter((j) => j.id !== result.job.id),
    ])
  }

  async function fetchChapterRangeMeta(): Promise<{
    from: number
    to: number
  } | null> {
    if (!selectedPick || !selectedPickSite) {
      setSubmitError("Choose a Saved pick first.")
      return null
    }
    if (
      selectedPickSite.adapter.family !== "api" &&
      selectedPickSite.adapter.family !== "scrape"
    ) {
      setSubmitError("This site cannot fetch chapters.")
      return null
    }
    const from = Math.trunc(chapterFrom)
    const to = Math.trunc(chapterTo)
    if (
      !Number.isFinite(from) ||
      !Number.isFinite(to) ||
      from < 1 ||
      to < from
    ) {
      setSubmitError("Chapter range must satisfy 1 ≤ from ≤ to.")
      return null
    }
    return { from, to }
  }

  async function onPreviewChapter() {
    setSubmitError(null)
    const range = await fetchChapterRangeMeta()
    if (!range || !selectedPick || !selectedPickSite) return
    setPreviewing(true)
    try {
      const chapter = await helperFetchChapter({
        adapter: selectedPickSite.adapter as unknown as Record<string, unknown>,
        novelKey: selectedPick.novelKey,
        chapter: range.from,
      })
      if (!chapter.ok) {
        setFetchPreview(null)
        setSubmitError(`Chapter ${range.from}: ${chapter.error}`)
        return
      }
      setFetchPreview({
        chapter: range.from,
        title: chapter.title,
        text: chapter.text,
      })
    } finally {
      setPreviewing(false)
    }
  }

  async function onSubmitChapters() {
    setSubmitError(null)
    const ready = voiceReadyError()
    if (ready) {
      setSubmitError(ready)
      return
    }
    const range = await fetchChapterRangeMeta()
    if (!range || !selectedPick || !selectedPickSite) return

    setBatching(true)
    try {
      for (let n = range.from; n <= range.to; n++) {
        const chapter = await helperFetchChapter({
          adapter: selectedPickSite.adapter as unknown as Record<
            string,
            unknown
          >,
          novelKey: selectedPick.novelKey,
          chapter: n,
        })
        if (!chapter.ok) {
          setSubmitError(`Chapter ${n}: ${chapter.error}`)
          return
        }
        setFetchPreview({
          chapter: n,
          title: chapter.title,
          text: chapter.text,
        })
        const result = await createHelperJob({
          text: chapter.text,
          voiceId: selectedVoice!.id,
          engineVoiceId: selectedVoice!.engineVoiceId,
          modelId: selectedVoice!.modelId,
          sourceId: selectedPick.sourceId,
          savedPickId: selectedPick.id,
          chapter: n,
          playlistId: selectedPlaylistId,
        })
        if (!result.ok) {
          setSubmitError(`Chapter ${n}: ${result.error}`)
          return
        }
        setJobs((prev) => [
          result.job,
          ...prev.filter((j) => j.id !== result.job.id),
        ])
      }
    } finally {
      setBatching(false)
    }
  }

  const activeJobs = React.useMemo(
    () => jobs.filter((j) => j.status !== "succeeded"),
    [jobs]
  )
  const playingItem =
    processed.find((p) => p.id === playingId) ?? processed[0] ?? null

  React.useEffect(() => {
    if (playingItem && playingItem.id !== playingId) {
      setPlayingId(playingItem.id)
    }
    if (!playingItem && playingId) {
      setPlayingId(null)
    }
  }, [playingItem, playingId])

  const playingVoiceName =
    voices.find((v) => v.id === playingItem?.voiceId)?.name ?? null

  function itemTitle(item: HelperProcessedItem): string {
    return processedItemTitle(item, {
      sourceName: item.sourceId
        ? (sourceNameById.get(item.sourceId) ?? null)
        : null,
      voiceName: voices.find((v) => v.id === item.voiceId)?.name ?? null,
    })
  }

  function openPlayerPreview() {
    if (!playingItem) {
      setSubmitError("Process something first to open the player.")
      return
    }
    setSubmitError(null)
    setAsideMode(null)
    openItem(
      playingItem,
      itemTitle(playingItem),
      processed.map((item) => ({ id: item.id, title: itemTitle(item) }))
    )
  }

  const selectedPlaylist =
    selectedPlaylistId != null
      ? (playlists.find((p) => p.id === selectedPlaylistId) ?? null)
      : null
  const playlistSelectValue = selectedPlaylist
    ? selectedPlaylist.id
    : NONE_PLAYLIST
  const playlistSelectLabel = selectedPlaylist?.name ?? "No playlist"

  return (
    <div
      className="-m-6 flex min-h-[calc(100svh-4rem)] flex-col gap-4 p-6 md:flex-row md:gap-0 md:divide-x md:divide-border"
      data-testid="kitchen-board"
    >
      <section
        className="flex min-h-0 flex-1 flex-col gap-3 md:pr-4"
        data-testid="kitchen-voices"
      >
        <div className="grid gap-1.5">
          <Select
            value={collectionSelectValue}
            onValueChange={(next) => {
              if (next == null) return
              const id = String(next)
              setSelectedCollectionId(id === ALL_VOICES ? null : id)
            }}
          >
            <SelectTrigger
              data-testid="kitchen-voices-collection"
              aria-label="Voice collection"
              className="w-full font-heading text-sm font-medium"
            >
              <SelectValue placeholder="All voices">
                {collectionSelectLabel}
              </SelectValue>
            </SelectTrigger>
            <SelectContent
              align="start"
              alignItemWithTrigger={false}
              className="min-w-48"
            >
              <SelectItem value={ALL_VOICES}>All voices</SelectItem>
              {collections.map((collection) => (
                <SelectItem key={collection.id} value={collection.id}>
                  {collection.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs text-muted-foreground">
          {modelsLoading
            ? "Checking installed models…"
            : state !== "connected"
              ? "Connect the helper to see installed-model voices."
              : `${usableVoices.length} voices ready`}
        </p>
        <div className="min-h-48 flex-1 space-y-2 overflow-y-auto">
          {usableVoices.map((voice) => {
            const gender = voiceGender(voice)
            const language = voiceLanguage(voice)
            const meta = [gender, language].filter(Boolean).join(" · ")
            const kind = sampleKindFor(voice)
            const sampleKey = kind ? samplePlayerKey(voice.id, kind) : null
            const samplePlaying =
              sampleKey != null &&
              samplePlayer.playing &&
              samplePlayer.activeKey === sampleKey
            return (
              <div
                key={voice.id}
                data-testid={`kitchen-voice-${voice.engineVoiceId}`}
                className={cn(
                  "flex w-full items-center gap-1 rounded-lg border transition-colors",
                  selectedVoiceId === voice.id
                    ? "border-primary bg-muted"
                    : "border-border hover:bg-muted/50"
                )}
              >
                <button
                  type="button"
                  className="flex min-w-0 flex-1 flex-col gap-0.5 px-3 py-2 text-left text-sm"
                  onClick={() => {
                    const alreadySelected = selectedVoiceId === voice.id
                    setSelectedVoiceId(voice.id)
                    if (!kind) return
                    if (alreadySelected && samplePlaying) return
                    void samplePlayer.play(voice.id, kind)
                  }}
                >
                  <span className="font-medium text-foreground">
                    {voice.name}
                  </span>
                  {meta ? (
                    <span className="text-xs text-muted-foreground">{meta}</span>
                  ) : null}
                </button>
                {kind ? (
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    className="mr-1.5 shrink-0"
                    aria-label={
                      samplePlaying
                        ? `Pause ${voice.name} sample`
                        : `Play ${voice.name} sample`
                    }
                    data-testid={`kitchen-voice-play-${voice.engineVoiceId}`}
                    onClick={() => {
                      setSelectedVoiceId(voice.id)
                      void samplePlayer.toggle(voice.id, kind)
                    }}
                  >
                    <HugeiconsIcon
                      icon={samplePlaying ? PauseIcon : PlayIcon}
                      strokeWidth={2}
                    />
                  </Button>
                ) : null}
              </div>
            )
          })}
        </div>
        {selectedVoice && !modelInstalled && installInfo ? (
          <div
            className="rounded-lg border border-border bg-muted/40 p-3"
            data-testid="kitchen-install-prompt"
          >
            <p className="text-sm font-medium">
              Install {installInfo.modelName}
            </p>
            <p className="text-xs text-muted-foreground">
              Size: {formatModelSize(installInfo.sizeBytes)}
            </p>
            <p className="text-xs text-muted-foreground">
              {installInfo.hardwareRequirements}
            </p>
            <Button
              type="button"
              className="mt-2"
              disabled={installing || state !== "connected"}
              onClick={() => void onInstallModel()}
            >
              {installing ? "Installing…" : `Install ${installInfo.modelName}`}
            </Button>
          </div>
        ) : null}
      </section>

      <section
        className="flex min-h-0 flex-1 flex-col gap-3 md:px-4"
        data-testid="kitchen-source"
      >
        <div className="flex items-center justify-between gap-2">
          <SectionHeading
            href="/processed/sources"
            testId="kitchen-source-link"
          >
            Source
          </SectionHeading>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {sourceMode === "source" ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-testid="kitchen-preview-chapter"
                disabled={batching || previewing || !selectedPick}
                onClick={() => void onPreviewChapter()}
              >
                <HugeiconsIcon
                  icon={ViewIcon}
                  strokeWidth={2}
                  data-icon="inline-start"
                />
                {previewing ? "Previewing…" : "Preview"}
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              data-testid="kitchen-process"
              disabled={batching || previewing}
              onClick={() =>
                void (sourceMode === "paste"
                  ? onSubmitPaste()
                  : onSubmitChapters())
              }
            >
              <HugeiconsIcon
                icon={AiAudioIcon}
                strokeWidth={2}
                data-icon="inline-start"
              />
              {batching ? "Fetching…" : "Process"}
            </Button>
          </div>
        </div>

        <div
          className="inline-flex w-fit rounded-lg border border-border bg-muted/40 p-0.5"
          data-testid="kitchen-source-mode"
          role="group"
          aria-label="Source mode"
        >
          {(
            [
              ["paste", "Paste"],
              ["source", "Source"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              data-testid={`kitchen-mode-${value}`}
              aria-pressed={sourceMode === value}
              onClick={() => setSourceMode(value)}
              className={cn(
                "rounded-md px-3 py-1 text-sm transition-colors",
                sourceMode === value
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {hardware?.warnings?.length ? (
          <div
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive"
            data-testid="kitchen-hardware-warnings"
          >
            {hardware.warnings.map((w) => (
              <p key={w.code}>{w.message}</p>
            ))}
          </div>
        ) : null}

        <div className="grid gap-1.5" data-testid="kitchen-playlist">
          <Label htmlFor="kitchen-playlist" className="text-xs text-muted-foreground">
            Save to playlist
          </Label>
          <Select
            value={playlistSelectValue}
            onValueChange={(next) => {
              if (next == null) return
              const id = String(next)
              if (id === NEW_PLAYLIST) {
                setAsideMode({ kind: "new-playlist" })
                return
              }
              setSelectedPlaylistId(id === NONE_PLAYLIST ? null : id)
            }}
          >
            <SelectTrigger
              id="kitchen-playlist"
              data-testid="kitchen-playlist-trigger"
              disabled={state !== "connected"}
              className="w-full"
            >
              <SelectValue placeholder="No playlist">
                {playlistSelectLabel}
              </SelectValue>
            </SelectTrigger>
            <SelectContent
              align="start"
              alignItemWithTrigger={false}
              className="min-w-48"
            >
              <SelectItem value={NONE_PLAYLIST}>No playlist</SelectItem>
              {playlists.map((playlist) => (
                <SelectItem key={playlist.id} value={playlist.id}>
                  {playlist.name}
                </SelectItem>
              ))}
              <SelectItem value={NEW_PLAYLIST}>New playlist…</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {sourceMode === "paste" ? (
          <>
            <Label htmlFor="kitchen-text" className="sr-only">
              Text to process
            </Label>
            <textarea
              id="kitchen-text"
              data-testid="kitchen-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste text to synthesize…"
              className="min-h-48 flex-1 resize-none rounded-lg border border-border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="relative" data-testid="kitchen-from">
              <Label className="mb-1.5 block text-xs text-muted-foreground">
                From
              </Label>
              <Button
                type="button"
                variant="outline"
                className="w-full justify-between font-normal"
                data-testid="kitchen-from-trigger"
                disabled={!hydrated}
                onClick={() => setFromOpen((o) => !o)}
              >
                <span className="truncate">
                  {selectedPick
                    ? `${selectedPick.title} · ${selectedPick.siteName}`
                    : "Choose a Saved pick…"}
                </span>
                <span className="text-muted-foreground">▾</span>
              </Button>
              {fromOpen ? (
                <div
                  className="absolute z-20 mt-1 w-full rounded-lg border border-border bg-background p-2 shadow-md"
                  data-testid="kitchen-from-menu"
                >
                  <Input
                    value={fromFilter}
                    onChange={(e) => setFromFilter(e.target.value)}
                    placeholder="Search picks…"
                    aria-label="Filter saved picks"
                    data-testid="kitchen-from-filter"
                    className="mb-2"
                  />
                  <div className="max-h-48 space-y-0.5 overflow-y-auto">
                    {filteredPicks.map((pick) => (
                      <button
                        key={pick.id}
                        type="button"
                        data-testid={`kitchen-from-pick-${pick.id}`}
                        onClick={() => {
                          setSelectedPickId(pick.id)
                          setFromOpen(false)
                          setFromFilter("")
                        }}
                        className={cn(
                          "flex w-full flex-col rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
                          selectedPickId === pick.id && "bg-muted"
                        )}
                      >
                        <span className="font-medium">{pick.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {pick.siteName} · {pick.lastChapter} ch done
                        </span>
                      </button>
                    ))}
                    {filteredPicks.length === 0 ? (
                      <p className="px-2 py-2 text-xs text-muted-foreground">
                        No Saved picks yet.
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    data-testid="kitchen-from-add-new"
                    onClick={() => {
                      setFromOpen(false)
                      setAsideMode({ kind: "chooser" })
                    }}
                    className="mt-1 w-full rounded-md border border-dashed border-border px-2 py-2 text-left text-sm font-medium hover:bg-muted"
                  >
                    + add new
                  </button>
                </div>
              ) : null}
            </div>

            {selectedPick ? (
              <div
                className="rounded-lg border border-border bg-muted/30 p-3"
                data-testid="kitchen-pick-progress"
              >
                <p className="text-sm font-medium text-foreground">
                  {selectedPick.title}
                </p>
                <p className="text-xs text-muted-foreground">
                  {selectedPick.siteName} · {selectedPick.lastChapter} chapters
                  done
                </p>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <div className="grid gap-1">
                    <Label htmlFor="kitchen-chapter-from" className="text-xs">
                      From
                    </Label>
                    <Input
                      id="kitchen-chapter-from"
                      data-testid="kitchen-chapter-from"
                      type="number"
                      min={1}
                      value={chapterFrom}
                      onChange={(e) =>
                        setChapterFrom(Number(e.target.value) || 1)
                      }
                      className="w-24"
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor="kitchen-chapter-to" className="text-xs">
                      To
                    </Label>
                    <Input
                      id="kitchen-chapter-to"
                      data-testid="kitchen-chapter-to"
                      type="number"
                      min={1}
                      value={chapterTo}
                      onChange={(e) =>
                        setChapterTo(Number(e.target.value) || 1)
                      }
                      className="w-24"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <p className="flex-1 text-sm text-muted-foreground">
                Pick a Saved novel or add a new one to process chapters x–y.
              </p>
            )}
            {fetchPreview ? (
              <div
                className="flex min-h-40 flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3"
                data-testid="kitchen-fetch-preview"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      Fetched · ch {fetchPreview.chapter}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {fetchPreview.title}
                    </p>
                  </div>
                  <p className="shrink-0 text-xs text-muted-foreground">
                    {fetchPreview.text.split(/\s+/).filter(Boolean).length}{" "}
                    words
                  </p>
                </div>
                <pre className="max-h-56 overflow-y-auto rounded-md bg-background/60 p-2 text-xs leading-relaxed whitespace-pre-wrap text-foreground">
                  {fetchPreview.text}
                </pre>
              </div>
            ) : null}
          </div>
        )}

        {submitError ? (
          <p className="text-sm text-destructive" data-testid="kitchen-error">
            {submitError}
          </p>
        ) : null}
      </section>

      <section
        className="flex min-h-0 flex-1 flex-col gap-3 md:pl-4"
        data-testid="kitchen-queue"
      >
        <div
          className="flex shrink-0 flex-col gap-2 border-b border-border pb-3"
          data-testid="kitchen-player"
        >
          <SectionHeading
            testId="kitchen-player-link"
            onClick={openPlayerPreview}
          >
            Player
          </SectionHeading>
          {playingItem ? (
            <KitchenMiniPlayer
              itemId={playingItem.id}
              title={itemTitle(playingItem)}
              voiceName={playingVoiceName}
              src={helperProcessedAudioUrl(playingItem.id)}
              knownDuration={playingItem.durationSeconds}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Process text to hear the latest audio here.
            </p>
          )}
        </div>

        <div
          className="flex min-h-0 flex-1 flex-col gap-2 border-b border-border pb-3"
          data-testid="kitchen-latest"
        >
          <SectionHeading href="/processed" testId="kitchen-latest-link">
            Latest
          </SectionHeading>
          <div className="min-h-24 flex-1 space-y-2 overflow-y-auto">
            {processed.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No processed audio yet.
              </p>
            ) : (
              processed.map((item) => {
                const selected = playingItem?.id === item.id
                const voiceName =
                  voices.find((v) => v.id === item.voiceId)?.name ?? null
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`kitchen-latest-${item.id}`}
                    onClick={() => setPlayingId(item.id)}
                    className={cn(
                      "flex w-full flex-col gap-0.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                      selected
                        ? "border-primary bg-muted"
                        : "border-border hover:bg-muted/50"
                    )}
                  >
                    <span className="font-medium text-foreground">
                      {voiceName ?? "Processed"}
                      {item.chapter != null ? ` · ch ${item.chapter}` : ""}
                    </span>
                    <span className="line-clamp-2 text-xs text-muted-foreground">
                      {item.text}
                    </span>
                  </button>
                )
              })
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <SectionHeading href="/local/queue" testId="kitchen-queue-link">
            Queue{queuePaused ? " · paused" : ""}
          </SectionHeading>
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="kitchen-queue-pause"
            disabled={state !== "connected"}
            onClick={() =>
              void (queuePaused ? resumeHelperJobs() : pauseHelperJobs()).then(
                (r) => {
                  if (r.ok) {
                    setJobs(r.snapshot.jobs)
                    setQueuePaused(r.snapshot.paused)
                  }
                }
              )
            }
          >
            {queuePaused ? "Resume" : "Pause"}
          </Button>
        </div>
        <div className="min-h-32 flex-1 space-y-2 overflow-y-auto">
          {activeJobs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active jobs.</p>
          ) : (
            activeJobs.map((job) => {
              const fill =
                job.status === "running"
                  ? Math.round(Math.max(0, Math.min(1, job.progress)) * 100)
                  : 0
              return (
                <div
                  key={job.id}
                  data-testid={`kitchen-job-${job.id}`}
                  className="relative overflow-hidden rounded-lg border border-border text-sm"
                >
                  {job.status === "running" ? (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-y-0 left-0 bg-primary/20 transition-[width] duration-500 ease-out"
                      style={{ width: `${fill}%` }}
                      data-testid={`kitchen-job-progress-${job.id}`}
                    />
                  ) : null}
                  <div className="relative p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium capitalize">
                        {job.status}
                        {job.chapter != null ? ` · ch ${job.chapter}` : ""}
                        {job.status === "running" && fill > 0
                          ? ` · ${fill}%`
                          : ""}
                      </span>
                      {job.status === "waiting" || job.status === "running" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          data-testid={`kitchen-stop-${job.id}`}
                          onClick={() =>
                            void stopHelperJob(job.id).then((r) => {
                              if (r.ok) {
                                setJobs((prev) =>
                                  prev.map((j) =>
                                    j.id === r.job.id ? r.job : j
                                  )
                                )
                              }
                            })
                          }
                        >
                          Stop
                        </Button>
                      ) : null}
                    </div>
                    <p className="mt-1 line-clamp-2 text-muted-foreground">
                      {job.text}
                    </p>
                    {job.deviceName ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {job.computeBackend} · {job.deviceName}
                      </p>
                    ) : null}
                    {job.error ? (
                      <p className="mt-1 text-xs text-destructive">
                        {job.error}
                      </p>
                    ) : null}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </section>
    </div>
  )
}
