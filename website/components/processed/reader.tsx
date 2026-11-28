"use client"

import * as React from "react"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  PauseIcon,
  PlayIcon,
} from "@hugeicons/core-free-icons"

import { useProcessedPlayer } from "@/components/processed/pinned-player"
import { Button } from "@/components/ui/button"
import { FilterSelect } from "@/components/ui/filter-select"
import {
  locate,
  marksByPart,
  splitPart,
  type Timeline,
} from "@/lib/timeline"
import { cn } from "@/lib/utils"

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const
const SPEED_OPTIONS = SPEEDS.map((speed) => ({
  value: String(speed),
  label: `${speed}×`,
}))

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00"
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, "0")}`
}

function ReaderColumn({
  texts,
  timeline,
  currentTime,
  onSeek,
}: {
  texts: readonly string[]
  timeline: Timeline
  currentTime: number
  onSeek: (markIndex: number) => void
}) {
  const position = locate(timeline, currentTime)
  const groups = marksByPart(timeline)
  const activeMark = position.mark

  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-2"
      data-testid="reader-column"
    >
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-3 text-base leading-relaxed">
          {texts.map((text, partIndex) => {
            const indices = groups[partIndex] ?? []
            const runs =
              indices.length > 0
                ? splitPart(text, indices, timeline.marks)
                : [{ text, mark: null as number | null }]
            return (
              <p key={partIndex} className="whitespace-pre-wrap">
                {runs.map((run, index) =>
                  run.mark == null ? (
                    <span key={`plain-${partIndex}-${index}`}>{run.text}</span>
                  ) : (
                    <button
                      key={`mark-${run.mark}-${index}`}
                      type="button"
                      className={cn(
                        "rounded-sm px-0.5 text-left transition-colors",
                        activeMark === run.mark
                          ? "bg-primary/20 text-foreground"
                          : "hover:bg-muted"
                      )}
                      onClick={() => onSeek(run.mark!)}
                    >
                      {run.text}
                    </button>
                  )
                )}
              </p>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export function ProcessedReader({
  layout = "aside",
  showOpenDetail = true,
}: {
  layout?: "aside" | "page"
  showOpenDetail?: boolean
}) {
  const {
    item,
    title,
    timeline,
    chromeCollapsed,
    playbackRate,
    playing,
    currentTime,
    duration,
    setChromeCollapsed,
    setPlaybackRate,
    togglePlay,
    seek,
    close,
    enterDetail,
  } = useProcessedPlayer()

  if (!item) return null

  function seekToMark(markIndex: number) {
    if (!timeline) return
    const mark = timeline.marks[markIndex]
    if (!mark) return
    seek(mark.start)
    if (!playing) togglePlay()
  }

  return (
    <div
      className={cn(
        "flex h-full min-h-0 flex-col",
        layout === "page" && "rounded-xl border border-border bg-card"
      )}
      data-testid="processed-reader"
    >
      {!chromeCollapsed ? (
        <div className="flex shrink-0 flex-col gap-3 border-b border-border px-4 py-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-heading truncate text-base font-medium text-foreground">
                {title}
              </h2>
              <p className="text-sm text-muted-foreground">
                {formatTime(currentTime)} / {formatTime(duration)}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Collapse chrome"
                onClick={() => setChromeCollapsed(true)}
              >
                <HugeiconsIcon icon={ArrowUp01Icon} strokeWidth={2} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Close reader"
                data-testid="reader-close"
                onClick={close}
              >
                <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="icon"
              aria-label={playing ? "Pause" : "Play"}
              data-testid="reader-play"
              onClick={togglePlay}
            >
              <HugeiconsIcon
                icon={playing ? PauseIcon : PlayIcon}
                strokeWidth={2}
              />
            </Button>
            <input
              type="range"
              min={0}
              max={Math.max(duration, 0.1)}
              step={0.05}
              value={Math.min(currentTime, duration || currentTime)}
              aria-label="Seek"
              className="min-w-0 flex-1"
              onChange={(event) => seek(Number(event.target.value))}
            />
            <FilterSelect
              aria-label="Speed"
              data-testid="reader-speed"
              size="sm"
              className="w-auto"
              value={String(playbackRate)}
              onValueChange={(next) => setPlaybackRate(Number(next))}
              options={SPEED_OPTIONS}
            />
          </div>

          {showOpenDetail && layout === "aside" ? (
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/processed/${item.id}`}
                data-testid="reader-open-detail"
                className="inline-flex h-8 items-center rounded-4xl border border-border bg-input/30 px-3 text-sm hover:bg-input/50"
                onClick={() => enterDetail()}
              >
                Open detail
              </Link>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
          <Button
            type="button"
            size="icon-sm"
            aria-label={playing ? "Pause" : "Play"}
            onClick={togglePlay}
          >
            <HugeiconsIcon
              icon={playing ? PauseIcon : PlayIcon}
              strokeWidth={2}
            />
          </Button>
          <span className="min-w-0 flex-1 truncate text-sm text-foreground">
            {title}
          </span>
          <FilterSelect
            aria-label="Speed"
            size="sm"
            className="w-auto"
            value={String(playbackRate)}
            onValueChange={(next) => setPlaybackRate(Number(next))}
            options={SPEED_OPTIONS}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Expand chrome"
            onClick={() => setChromeCollapsed(false)}
          >
            <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} />
          </Button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 text-base leading-relaxed text-foreground">
        {timeline ? (
          <ReaderColumn
            texts={[item.text]}
            timeline={timeline}
            currentTime={currentTime}
            onSeek={seekToMark}
          />
        ) : (
          <p className="whitespace-pre-wrap text-foreground/90">{item.text}</p>
        )}
      </div>
    </div>
  )
}
