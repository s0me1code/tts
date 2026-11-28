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
  paragraphCharRanges,
  paragraphMarkView,
  softSentenceRange,
  type DualSide,
} from "@/lib/dual-playback"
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

/** Blank-line paragraphs (same unit as Kitchen translate / dual parts). */
export function splitParagraphs(text: string): string[] {
  const parts = text.split(/\n\s*\n/)
  return parts.length > 0 ? parts : [text]
}

function ReaderColumn({
  texts,
  fullText,
  timeline,
  side,
  activeSide,
  activePart,
  currentTime,
  onSeekMark,
  onSeekPart,
  label,
}: {
  texts: readonly string[]
  /** Full source text; used to remap mark char offsets into each paragraph. */
  fullText?: string
  timeline: Timeline
  side?: DualSide
  activeSide: DualSide | null
  activePart: number
  /** Local time on this column's timeline (0 when the other side is speaking). */
  currentTime: number
  onSeekMark: (side: DualSide | undefined, markIndex: number) => void
  onSeekPart?: (side: DualSide | undefined, partIndex: number) => void
  label?: string
}) {
  const speaking = side != null && activeSide === side
  const position = speaking
    ? locate(timeline, currentTime)
    : { part: activePart, mark: -1 }
  const groups = marksByPart(timeline)
  const activeMark = speaking ? position.mark : -1
  const charRanges = fullText ? paragraphCharRanges(fullText) : null

  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-2"
      aria-label={label}
      data-testid={side ? `reader-column-${side}` : "reader-column"}
    >
      {label ? (
        <h3 className="shrink-0 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {label}
          {speaking ? (
            <span className="ml-2 text-primary normal-case">speaking</span>
          ) : null}
        </h3>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-3 text-base leading-relaxed">
          {texts.map((fallbackText, partIndex) => {
            const range = charRanges?.[partIndex]
            // Slice from fullText so mark char offsets always match the rendered string.
            const text =
              fullText && range
                ? fullText.slice(range.charStart, range.charEnd)
                : fallbackText
            const view = range
              ? paragraphMarkView(timeline, range)
              : {
                  indices: groups[partIndex] ?? [],
                  marks: timeline.marks,
                }
            const runs =
              view.indices.length > 0
                ? splitPart(text, view.indices, view.marks)
                : [{ text, mark: null as number | null }]
            const soft =
              activePart === partIndex ? softSentenceRange(text) : null
            return (
              <p
                key={partIndex}
                role={onSeekPart ? "button" : undefined}
                tabIndex={onSeekPart ? 0 : undefined}
                className={cn(
                  "whitespace-pre-wrap rounded-md px-1 py-0.5 transition-colors",
                  onSeekPart && "cursor-pointer hover:bg-muted/40",
                  soft && "bg-muted/60 ring-1 ring-primary/20"
                )}
                onClick={() => onSeekPart?.(side, partIndex)}
                onKeyDown={(event) => {
                  if (!onSeekPart) return
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault()
                    onSeekPart(side, partIndex)
                  }
                }}
              >
                {runs.map((run, index) => {
                  const inSentence = Boolean(soft)
                  if (run.mark == null) {
                    return (
                      <span
                        key={`plain-${partIndex}-${index}`}
                        className={cn(inSentence && "bg-primary/10")}
                      >
                        {run.text}
                      </span>
                    )
                  }
                  return (
                    <button
                      key={`mark-${run.mark}-${index}`}
                      type="button"
                      className={cn(
                        "rounded-sm px-0.5 text-left transition-colors",
                        inSentence && "bg-primary/10",
                        activeMark === run.mark
                          ? "bg-primary/20 text-foreground"
                          : "hover:bg-muted"
                      )}
                      onClick={(event) => {
                        event.stopPropagation()
                        onSeekMark(side, run.mark!)
                      }}
                    >
                      {run.text}
                    </button>
                  )
                })}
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
    secondaryPlaybackRate,
    playing,
    currentTime,
    localCurrentTime,
    duration,
    primaryLocalTime,
    secondaryLocalTime,
    primaryDuration,
    secondaryDuration,
    dualPair,
    primaryTimeline,
    secondaryTimeline,
    activeSide,
    activePart,
    setChromeCollapsed,
    setPlaybackRate,
    setSecondaryPlaybackRate,
    togglePlay,
    seek,
    seekSide,
    seekDual,
    close,
    enterDetail,
  } = useProcessedPlayer()

  if (!item) return null

  const dual = dualPair != null

  function seekToMark(side: DualSide | undefined, markIndex: number) {
    if (dual && side) {
      seekDual({ side, markIndex })
      return
    }
    if (!timeline) return
    const mark = timeline.marks[markIndex]
    if (!mark) return
    seek(mark.start)
    if (!playing) togglePlay()
  }

  function seekToPart(side: DualSide | undefined, partIndex: number) {
    if (dual && side) {
      seekDual({ side, part: partIndex })
      return
    }
    if (!timeline) return
    const part = timeline.parts[partIndex]
    if (!part) return
    seek(part.start)
    if (!playing) togglePlay()
  }

  const primaryTexts = dual
    ? splitParagraphs(dualPair.primary.text)
    : [item.text]
  const secondaryTexts = dual
    ? splitParagraphs(dualPair.secondary.text)
    : []

  return (
    <div
      className={cn(
        "flex h-full min-h-0 flex-col",
        layout === "page" && "rounded-xl border border-border bg-card"
      )}
      data-testid="processed-reader"
      data-dual={dual ? "true" : undefined}
    >
      {!chromeCollapsed ? (
        <div className="flex shrink-0 flex-col gap-3 border-b border-border px-4 py-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-heading truncate text-base font-medium text-foreground">
                {dual
                  ? `${dualPair.primaryTitle} + ${dualPair.secondaryTitle}`
                  : title}
              </h2>
              <p className="text-sm text-muted-foreground">
                {dual
                  ? "Each paragraph is read in L1, then L2."
                  : `${formatTime(currentTime)} / ${formatTime(duration)}`}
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
            {dual ? (
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "w-8 shrink-0 text-xs font-medium",
                      activeSide === "primary"
                        ? "text-primary"
                        : "text-muted-foreground"
                    )}
                  >
                    L1
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(primaryDuration, 0.1)}
                    step={0.05}
                    value={Math.min(
                      primaryLocalTime,
                      primaryDuration || primaryLocalTime
                    )}
                    aria-label="Primary seek"
                    data-testid="reader-seek-primary"
                    className="min-w-0 flex-1"
                    onChange={(event) =>
                      seekSide("primary", Number(event.target.value))
                    }
                  />
                  <span className="w-20 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                    {formatTime(primaryLocalTime)} /{" "}
                    {formatTime(primaryDuration)}
                  </span>
                  <FilterSelect
                    aria-label="Primary speed"
                    data-testid="reader-speed"
                    size="sm"
                    className="w-auto"
                    value={String(playbackRate)}
                    onValueChange={(next) => setPlaybackRate(Number(next))}
                    options={SPEED_OPTIONS}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "w-8 shrink-0 text-xs font-medium",
                      activeSide === "secondary"
                        ? "text-primary"
                        : "text-muted-foreground"
                    )}
                  >
                    L2
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(secondaryDuration, 0.1)}
                    step={0.05}
                    value={Math.min(
                      secondaryLocalTime,
                      secondaryDuration || secondaryLocalTime
                    )}
                    aria-label="Secondary seek"
                    data-testid="reader-seek-secondary"
                    className="min-w-0 flex-1"
                    onChange={(event) =>
                      seekSide("secondary", Number(event.target.value))
                    }
                  />
                  <span className="w-20 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                    {formatTime(secondaryLocalTime)} /{" "}
                    {formatTime(secondaryDuration)}
                  </span>
                  <FilterSelect
                    aria-label="Secondary speed"
                    data-testid="reader-speed-secondary"
                    size="sm"
                    className="w-auto"
                    value={String(secondaryPlaybackRate)}
                    onValueChange={(next) =>
                      setSecondaryPlaybackRate(Number(next))
                    }
                    options={SPEED_OPTIONS}
                  />
                </div>
              </div>
            ) : (
              <>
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
              </>
            )}
          </div>

          {showOpenDetail && layout === "aside" && !dual ? (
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
            aria-label={dual ? "Primary speed" : "Speed"}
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

      {dual && primaryTimeline && secondaryTimeline ? (
        <div className="flex min-h-0 flex-1 gap-4 overflow-hidden px-4 py-4">
          <ReaderColumn
            texts={primaryTexts}
            fullText={dualPair.primary.text}
            timeline={primaryTimeline}
            side="primary"
            activeSide={activeSide}
            activePart={activePart}
            currentTime={activeSide === "primary" ? localCurrentTime : 0}
            onSeekMark={seekToMark}
            onSeekPart={seekToPart}
            label="Primary"
          />
          <ReaderColumn
            texts={secondaryTexts}
            fullText={dualPair.secondary.text}
            timeline={secondaryTimeline}
            side="secondary"
            activeSide={activeSide}
            activePart={activePart}
            currentTime={activeSide === "secondary" ? localCurrentTime : 0}
            onSeekMark={seekToMark}
            onSeekPart={seekToPart}
            label="Secondary"
          />
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 text-base leading-relaxed text-foreground">
          {timeline ? (
            <ReaderColumn
              texts={primaryTexts}
              timeline={timeline}
              activeSide={null}
              activePart={-1}
              currentTime={localCurrentTime}
              onSeekMark={seekToMark}
            />
          ) : (
            <p className="whitespace-pre-wrap text-foreground/90">{item.text}</p>
          )}
        </div>
      )}
    </div>
  )
}
