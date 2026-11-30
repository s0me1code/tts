"use client"

import * as React from "react"
import { motion } from "motion/react"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Cancel01Icon,
  Download01Icon,
  PauseIcon,
  PlayIcon,
} from "@hugeicons/core-free-icons"

import {
  useShellActivity,
  type ShellDownload,
  type ShellNowPlaying,
} from "@/components/shell-activity/shell-activity"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  easeInOutTransition,
  headerActivityVariants,
} from "@/lib/animation"
import { cn } from "@/lib/utils"

function downloadTooltip(download: ShellDownload): string {
  if (download.status === "error") {
    return download.error ?? `${download.label} failed`
  }
  if (download.status === "done") {
    return `${download.label} · Done`
  }
  const detail = download.detail ? ` · ${download.detail}` : ""
  return `${download.label}${detail}`
}

function HeaderDownloadIcon({ downloads }: { downloads: ShellDownload[] }) {
  const primary = downloads[0]
  if (!primary) return null

  const failed = downloads.some((d) => d.status === "error")
  const done = downloads.every((d) => d.status === "done")
  const label =
    downloads.length === 1
      ? downloadTooltip(primary)
      : `${downloads.length} downloads · ${downloadTooltip(primary)}`

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn(
              "inline-flex size-8 items-center justify-center rounded-lg border border-border",
              failed && "text-destructive",
              done && "text-emerald-500",
              !failed && !done && "text-muted-foreground"
            )}
            data-testid="shell-download-widget"
            aria-label={label}
          />
        }
      >
        <HugeiconsIcon
          icon={Download01Icon}
          strokeWidth={2}
          className={cn("size-4", !failed && !done && "animate-pulse")}
        />
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}

function HeaderAudioPill({ session }: { session: ShellNowPlaying }) {
  return (
    <div
      className="flex max-w-72 items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-1.5 py-0.5"
      data-testid="shell-audio-widget"
    >
      {session.onTogglePlay ? (
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="size-7 shrink-0"
          aria-label={session.playing ? "Pause" : "Play"}
          onClick={session.onTogglePlay}
        >
          <HugeiconsIcon
            icon={session.playing ? PauseIcon : PlayIcon}
            strokeWidth={2}
          />
        </Button>
      ) : null}
      <div className="min-w-0 flex-1 py-0.5">
        <p className="truncate text-xs font-medium text-foreground">
          {session.title}
        </p>
        {session.subtitle ? (
          <p className="truncate text-[10px] text-muted-foreground">
            {session.subtitle}
          </p>
        ) : null}
      </div>
      {session.onStop ? (
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="size-7 shrink-0"
          aria-label="Stop"
          onClick={session.onStop}
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      ) : null}
    </div>
  )
}

export function HeaderActivity() {
  const { downloads, nowPlaying } = useShellActivity()
  const open = downloads.length > 0 || nowPlaying != null

  const snapshotRef = React.useRef<{
    downloads: ShellDownload[]
    nowPlaying: ShellNowPlaying | null
  }>({ downloads, nowPlaying })
  if (open) {
    snapshotRef.current = { downloads, nowPlaying }
  }
  const shown = open ? { downloads, nowPlaying } : snapshotRef.current

  return (
    <motion.div
      initial={false}
      variants={headerActivityVariants}
      animate={open ? "show" : "hide"}
      transition={easeInOutTransition}
      className="flex items-center justify-center gap-2"
      data-testid="header-activity"
      aria-hidden={!open}
    >
      {shown.downloads.length > 0 ? (
        <HeaderDownloadIcon downloads={shown.downloads} />
      ) : null}
      {shown.nowPlaying ? (
        <HeaderAudioPill session={shown.nowPlaying} />
      ) : null}
    </motion.div>
  )
}
