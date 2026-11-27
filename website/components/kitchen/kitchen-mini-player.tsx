"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { PauseIcon, PlayIcon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00"
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, "0")}`
}

export function KitchenMiniPlayer({
  itemId,
  title,
  voiceName,
  src,
  knownDuration,
}: {
  itemId: string
  title: string
  voiceName: string | null
  src: string
  knownDuration: number | null
}) {
  const audioRef = React.useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = React.useState(false)
  const [currentTime, setCurrentTime] = React.useState(0)
  const [duration, setDuration] = React.useState(knownDuration ?? 0)
  const [playbackRate, setPlaybackRate] = React.useState(1)

  React.useEffect(() => {
    setPlaying(false)
    setCurrentTime(0)
    setDuration(knownDuration ?? 0)
  }, [itemId, knownDuration])

  React.useEffect(() => {
    const el = audioRef.current
    if (el) el.playbackRate = playbackRate
  }, [playbackRate, itemId])

  function togglePlay() {
    const el = audioRef.current
    if (!el) return
    if (el.paused) {
      void el.play()
    } else {
      el.pause()
    }
  }

  const meta = [voiceName, duration > 0 ? formatClock(duration) : null]
    .filter(Boolean)
    .join(" · ")

  return (
    <div className="flex flex-col gap-2" data-testid="kitchen-mini-player">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">{title}</p>
        {meta ? (
          <p className="truncate text-xs text-muted-foreground">{meta}</p>
        ) : null}
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-2">
        <Button
          type="button"
          size="icon-sm"
          aria-label={playing ? "Pause" : "Play"}
          data-testid="kitchen-player-play"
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
          data-testid="kitchen-player-seek"
          className={cn(
            "h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-background",
            "[&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary",
            "[&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-primary"
          )}
          onChange={(event) => {
            const next = Number(event.target.value)
            const el = audioRef.current
            if (el) el.currentTime = next
            setCurrentTime(next)
          }}
        />
        <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground">
          {formatClock(currentTime)}
        </span>
        <button
          type="button"
          className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-foreground hover:bg-background/60"
          aria-label={`Playback speed ${playbackRate}×. Click to change.`}
          data-testid="kitchen-player-speed"
          onClick={() => {
            const idx = SPEEDS.indexOf(
              playbackRate as (typeof SPEEDS)[number]
            )
            const next = SPEEDS[(idx + 1) % SPEEDS.length] ?? 1
            setPlaybackRate(next)
          }}
        >
          {playbackRate}×
        </button>
      </div>

      <audio
        ref={audioRef}
        key={itemId}
        src={src}
        preload="metadata"
        data-testid="kitchen-player-audio"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(event) =>
          setCurrentTime(event.currentTarget.currentTime)
        }
        onLoadedMetadata={(event) => {
          const next = event.currentTarget.duration
          if (Number.isFinite(next) && next > 0) setDuration(next)
          event.currentTarget.playbackRate = playbackRate
        }}
        onDurationChange={(event) => {
          const next = event.currentTarget.duration
          if (Number.isFinite(next) && next > 0) setDuration(next)
        }}
      />
    </div>
  )
}
