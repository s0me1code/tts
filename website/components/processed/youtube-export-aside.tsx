"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Cancel01Icon,
  PauseIcon,
  PlayIcon,
} from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { FilterSelect } from "@/components/ui/filter-select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  cancelYoutubeExport,
  createYoutubeExport,
  disconnectYoutubeAuth,
  fetchProcessedTimeline,
  fetchYoutubeAuthStatus,
  fetchYoutubeExport,
  helperProcessedAudioUrl,
  startYoutubeAuth,
  type HelperPlaylist,
  type HelperPlaylistItem,
  type YoutubeAuthStatus,
  type YoutubeExport,
} from "@/lib/helper"
import { formatDuration, processedItemTitle } from "@/lib/processed-title"
import {
  locate,
  marksByPart,
  parseTimeline,
  splitPart,
  type Timeline,
} from "@/lib/timeline"
import { cn } from "@/lib/utils"
import {
  DEFAULT_YOUTUBE_CAPTION_STYLE,
  PREVIEW_DURATION_SECONDS,
  normalizeYoutubeCaptionStyle,
  type YoutubeCaptionStyle,
  type YoutubeCaptionVerticalAlign,
} from "@/lib/youtube-caption-style"

type ChapterReady = {
  runId: string
  text: string
  durationSeconds: number
  timeline: Timeline | null
}

export function YoutubeExportAside({
  playlist,
  tracks,
  voiceNames,
  sourceNameById,
  onClose,
}: {
  playlist: HelperPlaylist
  tracks: HelperPlaylistItem[]
  voiceNames: Record<string, string>
  sourceNameById: Map<string, string>
  onClose: () => void
}) {
  const [selectedIds, setSelectedIds] = React.useState<string[]>(() =>
    tracks.map((t) => t.runId)
  )
  const [style, setStyle] = React.useState<YoutubeCaptionStyle>(
    DEFAULT_YOUTUBE_CAPTION_STYLE
  )
  const [title, setTitle] = React.useState(playlist.name)
  const [description, setDescription] = React.useState("")
  const [auth, setAuth] = React.useState<YoutubeAuthStatus | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [exportJob, setExportJob] = React.useState<YoutubeExport | null>(null)
  const [chapters, setChapters] = React.useState<ChapterReady[]>([])
  const [loadingChapters, setLoadingChapters] = React.useState(false)

  const [previewPlaying, setPreviewPlaying] = React.useState(false)
  const [previewTime, setPreviewTime] = React.useState(0)
  const audioRef = React.useRef<HTMLAudioElement | null>(null)
  const chapterIndexRef = React.useRef(0)
  const offsetRef = React.useRef(0)
  const rafRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    setSelectedIds(tracks.map((t) => t.runId))
  }, [tracks])

  React.useEffect(() => {
    const controller = new AbortController()
    void fetchYoutubeAuthStatus(undefined, controller.signal).then((status) => {
      if (!controller.signal.aborted) setAuth(status)
    })
    return () => controller.abort()
  }, [])

  // Poll auth while waiting for browser OAuth.
  React.useEffect(() => {
    if (!auth || auth.connected || auth.status !== "waiting") return
    const id = window.setInterval(() => {
      void fetchYoutubeAuthStatus().then((status) => {
        if (status) setAuth(status)
      })
    }, 1500)
    return () => window.clearInterval(id)
  }, [auth])

  // Load timelines for selected chapters.
  React.useEffect(() => {
    const ordered = tracks.filter((t) => selectedIds.includes(t.runId))
    if (ordered.length === 0) {
      setChapters([])
      return
    }
    const controller = new AbortController()
    setLoadingChapters(true)
    void (async () => {
      const loaded: ChapterReady[] = []
      for (const track of ordered) {
        if (controller.signal.aborted) return
        const raw = await fetchProcessedTimeline(
          track.runId,
          undefined,
          controller.signal
        )
        const timeline = parseTimeline(raw)
        loaded.push({
          runId: track.runId,
          text: track.text,
          durationSeconds: Math.max(0.1, track.durationSeconds ?? 1),
          timeline,
        })
      }
      if (!controller.signal.aborted) {
        setChapters(loaded)
        setLoadingChapters(false)
      }
    })()
    return () => controller.abort()
  }, [tracks, selectedIds])

  // Poll export progress.
  React.useEffect(() => {
    if (!exportJob) return
    if (
      exportJob.status === "succeeded" ||
      exportJob.status === "failed" ||
      exportJob.status === "cancelled"
    ) {
      return
    }
    const id = window.setInterval(() => {
      void fetchYoutubeExport(exportJob.id).then((next) => {
        if (next) setExportJob(next)
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [exportJob])

  const previewCap = React.useMemo(() => {
    const total = chapters.reduce((sum, c) => sum + c.durationSeconds, 0)
    return Math.min(PREVIEW_DURATION_SECONDS, total)
  }, [chapters])

  const activePreview = React.useMemo(() => {
    let remaining = previewTime
    for (let i = 0; i < chapters.length; i++) {
      const chapter = chapters[i]!
      if (remaining <= chapter.durationSeconds) {
        return { chapter, localTime: remaining, index: i }
      }
      remaining -= chapter.durationSeconds
    }
    const last = chapters[chapters.length - 1]
    return last
      ? {
          chapter: last,
          localTime: last.durationSeconds,
          index: chapters.length - 1,
        }
      : null
  }, [chapters, previewTime])

  function stopPreviewRaf() {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }

  function stopPreview() {
    stopPreviewRaf()
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.removeAttribute("src")
      audio.load()
    }
    setPreviewPlaying(false)
  }

  React.useEffect(() => () => stopPreview(), [])

  function tickPreview() {
    const audio = audioRef.current
    if (!audio) return
    const global = offsetRef.current + audio.currentTime
    if (global >= previewCap) {
      setPreviewTime(previewCap)
      stopPreview()
      return
    }
    setPreviewTime(global)
    rafRef.current = requestAnimationFrame(tickPreview)
  }

  async function playChapterAt(index: number, localSeek = 0) {
    const chapter = chapters[index]
    const audio = audioRef.current
    if (!chapter || !audio) return
    let offset = 0
    for (let i = 0; i < index; i++) {
      offset += chapters[i]!.durationSeconds
    }
    if (offset >= previewCap) {
      stopPreview()
      return
    }
    chapterIndexRef.current = index
    offsetRef.current = offset
    audio.src = helperProcessedAudioUrl(chapter.runId)
    audio.currentTime = localSeek
    try {
      await audio.play()
      setPreviewPlaying(true)
      stopPreviewRaf()
      rafRef.current = requestAnimationFrame(tickPreview)
    } catch {
      setPreviewPlaying(false)
      setError("Could not play preview audio")
    }
  }

  function togglePreview() {
    if (previewPlaying) {
      audioRef.current?.pause()
      stopPreviewRaf()
      setPreviewPlaying(false)
      return
    }
    if (chapters.length === 0) return
    if (previewTime >= previewCap - 0.05) {
      setPreviewTime(0)
      void playChapterAt(0, 0)
      return
    }
    const active = activePreview
    if (!active) {
      void playChapterAt(0, 0)
      return
    }
    void playChapterAt(active.index, active.localTime)
  }

  function onAudioEnded() {
    const next = chapterIndexRef.current + 1
    const nextOffset =
      offsetRef.current + (chapters[chapterIndexRef.current]?.durationSeconds ?? 0)
    if (next >= chapters.length || nextOffset >= previewCap) {
      setPreviewTime(Math.min(previewCap, nextOffset))
      stopPreview()
      return
    }
    void playChapterAt(next, 0)
  }

  function toggleChapter(runId: string) {
    setSelectedIds((prev) => {
      if (prev.includes(runId)) {
        if (prev.length === 1) return prev
        return prev.filter((id) => id !== runId)
      }
      const next = [...prev, runId]
      // Keep playlist order.
      return tracks.map((t) => t.runId).filter((id) => next.includes(id))
    })
    stopPreview()
    setPreviewTime(0)
  }

  function patchStyle<K extends keyof YoutubeCaptionStyle>(
    key: K,
    value: YoutubeCaptionStyle[K]
  ) {
    setStyle((prev) => normalizeYoutubeCaptionStyle({ ...prev, [key]: value }))
  }

  async function onConnect() {
    setError(null)
    const result = await startYoutubeAuth()
    if (!result.ok) {
      setError(result.error)
      return
    }
    setAuth(result.status)
  }

  async function onDisconnect() {
    setError(null)
    const result = await disconnectYoutubeAuth()
    if (!result.ok) {
      setError(result.error)
      return
    }
    setAuth(result.status)
  }

  async function onRender() {
    setError(null)
    if (!auth?.connected) {
      setError("Connect YouTube first")
      return
    }
    if (selectedIds.length === 0) {
      setError("Select at least one chapter")
      return
    }
    stopPreview()
    const result = await createYoutubeExport({
      playlistId: playlist.id,
      runIds: selectedIds,
      style,
      title: title.trim() || playlist.name,
      description: description.trim(),
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    setExportJob(result.export)
  }

  async function onCancelExport() {
    if (!exportJob) return
    const result = await cancelYoutubeExport(exportJob.id)
    if (result.ok) setExportJob(result.export)
  }

  const stageAlign =
    style.verticalAlign === "top"
      ? "items-start"
      : style.verticalAlign === "bottom"
        ? "items-end"
        : "items-center"

  const activeMark =
    activePreview?.chapter.timeline != null
      ? locate(activePreview.chapter.timeline, activePreview.localTime).mark
      : -1

  const textRuns = React.useMemo(() => {
    if (!activePreview?.chapter.timeline) {
      return [{ text: activePreview?.chapter.text ?? "", mark: null as number | null }]
    }
    const timeline = activePreview.chapter.timeline
    const groups = marksByPart(timeline)
    const group = groups[0]
    if (!group || group.length === 0) {
      return [{ text: activePreview.chapter.text, mark: null as number | null }]
    }
    // Prefer the part that contains the active mark.
    const part =
      activeMark >= 0 ? timeline.marks[activeMark]?.part ?? 0 : 0
    const indices = groups[part] ?? group
    return splitPart(activePreview.chapter.text, indices, timeline.marks)
  }, [activePreview, activeMark])

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      data-testid="youtube-export-aside"
    >
      <audio ref={audioRef} className="hidden" onEnded={onAudioEnded} />
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="font-heading text-base font-medium">Export to YouTube</h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close"
          onClick={() => {
            stopPreview()
            onClose()
          }}
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <section className="flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">
            Chapters ({selectedIds.length}/{tracks.length})
          </p>
          <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
            {tracks.map((track) => {
              const checked = selectedIds.includes(track.runId)
              const label = processedItemTitle(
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
                  translation: null,
                  secondaryVoiceId: null,
                  bilingual: false,
                },
                {
                  sourceName: track.sourceId
                    ? sourceNameById.get(track.sourceId)
                    : null,
                  voiceName: voiceNames[track.voiceId],
                }
              )
              return (
                <button
                  key={track.runId}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggleChapter(track.runId)}
                  className={cn(
                    "rounded-md border px-2 py-1.5 text-left text-sm",
                    checked
                      ? "border-primary bg-muted"
                      : "border-border opacity-60"
                  )}
                >
                  <span className="font-medium">{label}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {formatDuration(track.durationSeconds)}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">
            Preview (first {PREVIEW_DURATION_SECONDS}s)
          </p>
          <div
            className={cn(
              "relative flex aspect-video w-full overflow-hidden rounded-lg",
              stageAlign,
              "justify-center"
            )}
            style={{ backgroundColor: style.backgroundColor }}
            data-testid="youtube-preview-stage"
          >
            <div
              className="rounded-md text-center leading-snug"
              style={{
                color: style.textColor,
                backgroundColor: style.boxColor,
                padding: Math.max(8, style.boxPadding / 6),
                maxWidth: `${style.maxWidthFraction * 100}%`,
                fontSize: Math.max(12, style.fontSize / 4),
                margin:
                  style.verticalAlign === "top"
                    ? `${Math.max(8, style.boxPadding / 6)}px auto auto`
                    : style.verticalAlign === "bottom"
                      ? `auto auto ${Math.max(8, style.boxPadding / 6)}px`
                      : "auto",
              }}
            >
              {loadingChapters ? (
                <span className="text-muted-foreground">Loading…</span>
              ) : (
                textRuns.map((run, index) => (
                  <span
                    key={index}
                    style={
                      run.mark != null && run.mark === activeMark
                        ? { color: style.highlightColor }
                        : undefined
                    }
                  >
                    {run.text}
                  </span>
                ))
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={chapters.length === 0 || loadingChapters}
              onClick={togglePreview}
              data-testid="youtube-preview-toggle"
            >
              <HugeiconsIcon
                icon={previewPlaying ? PauseIcon : PlayIcon}
                strokeWidth={2}
              />
              {previewPlaying ? "Pause" : "Play preview"}
            </Button>
            <span className="text-xs text-muted-foreground">
              {formatDuration(previewTime)} / {formatDuration(previewCap)}
            </span>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="yt-bg">Background</Label>
            <Input
              id="yt-bg"
              type="color"
              value={toColorInput(style.backgroundColor)}
              onChange={(e) => patchStyle("backgroundColor", e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="yt-text">Text</Label>
            <Input
              id="yt-text"
              type="color"
              value={toColorInput(style.textColor)}
              onChange={(e) => patchStyle("textColor", e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="yt-hi">Highlight</Label>
            <Input
              id="yt-hi"
              type="color"
              value={toColorInput(style.highlightColor)}
              onChange={(e) => patchStyle("highlightColor", e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="yt-box">Box</Label>
            <Input
              id="yt-box"
              type="color"
              value={toColorInput(style.boxColor)}
              onChange={(e) =>
                patchStyle("boxColor", withAlpha(e.target.value, 0.72))
              }
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="yt-align">Position</Label>
            <FilterSelect
              id="yt-align"
              value={style.verticalAlign}
              onValueChange={(next) =>
                patchStyle(
                  "verticalAlign",
                  next as YoutubeCaptionVerticalAlign
                )
              }
              options={[
                { value: "top", label: "Top" },
                { value: "center", label: "Center" },
                { value: "bottom", label: "Bottom" },
              ]}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="yt-pad">Box padding</Label>
            <Input
              id="yt-pad"
              type="number"
              min={8}
              max={160}
              value={style.boxPadding}
              onChange={(e) =>
                patchStyle("boxPadding", Number(e.target.value) || 48)
              }
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="yt-width">Max width %</Label>
            <Input
              id="yt-width"
              type="number"
              min={20}
              max={100}
              value={Math.round(style.maxWidthFraction * 100)}
              onChange={(e) =>
                patchStyle(
                  "maxWidthFraction",
                  Math.min(1, Math.max(0.2, (Number(e.target.value) || 80) / 100))
                )
              }
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="yt-size">Font size</Label>
            <Input
              id="yt-size"
              type="number"
              min={24}
              max={120}
              value={style.fontSize}
              onChange={(e) =>
                patchStyle("fontSize", Number(e.target.value) || 56)
              }
            />
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <Label htmlFor="yt-title">Title</Label>
          <Input
            id="yt-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Label htmlFor="yt-desc">Description</Label>
          <Input
            id="yt-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional"
          />
        </section>

        <section className="flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">YouTube</p>
          {auth?.connected ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">
                Connected
                {auth.channelTitle ? ` · ${auth.channelTitle}` : ""}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void onDisconnect()}
              >
                Disconnect
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {!auth?.configured && auth?.hint ? (
                <p className="text-xs text-muted-foreground">{auth.hint}</p>
              ) : null}
              <Button
                type="button"
                size="sm"
                disabled={!auth?.configured && auth !== null}
                onClick={() => void onConnect()}
                data-testid="youtube-connect"
              >
                {auth?.status === "waiting"
                  ? "Waiting for browser…"
                  : "Connect YouTube"}
              </Button>
              {auth?.error ? (
                <p className="text-sm text-destructive">{auth.error}</p>
              ) : null}
            </div>
          )}
        </section>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={
              !auth?.connected ||
              selectedIds.length === 0 ||
              exportJob?.status === "waiting" ||
              exportJob?.status === "running"
            }
            onClick={() => void onRender()}
            data-testid="youtube-render-upload"
          >
            Render & upload
          </Button>
          {exportJob &&
          (exportJob.status === "waiting" ||
            exportJob.status === "running") ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void onCancelExport()}
            >
              Cancel
            </Button>
          ) : null}
        </div>

        {exportJob ? (
          <div
            className="rounded-lg border border-border px-3 py-2 text-sm"
            data-testid="youtube-export-status"
          >
            <p>
              Status: {exportJob.status}
              {exportJob.status === "running" || exportJob.status === "waiting"
                ? ` · ${Math.round(exportJob.progress * 100)}%`
                : ""}
            </p>
            {exportJob.error ? (
              <p className="text-destructive">{exportJob.error}</p>
            ) : null}
            {exportJob.youtubeUrl ? (
              <a
                href={exportJob.youtubeUrl}
                target="_blank"
                rel="noreferrer"
                className="text-primary underline"
              >
                Open on YouTube
              </a>
            ) : null}
          </div>
        ) : null}

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </div>
    </div>
  )
}

function toColorInput(value: string): string {
  if (value.startsWith("#") && (value.length === 7 || value.length === 4)) {
    if (value.length === 4) {
      return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`
    }
    return value
  }
  const match = value.match(
    /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i
  )
  if (match) {
    const r = Number(match[1]).toString(16).padStart(2, "0")
    const g = Number(match[2]).toString(16).padStart(2, "0")
    const b = Number(match[3]).toString(16).padStart(2, "0")
    return `#${r}${g}${b}`
  }
  return "#0f172a"
}

function withAlpha(hex: string, alpha: number): string {
  const normalized = toColorInput(hex)
  const r = Number.parseInt(normalized.slice(1, 3), 16)
  const g = Number.parseInt(normalized.slice(3, 5), 16)
  const b = Number.parseInt(normalized.slice(5, 7), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}
