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
import { useSidebar } from "@/components/ui/sidebar"
import {
  easeInOutTransition,
  shellDockSlideVariants,
  shellDockVariants,
} from "@/lib/animation"
import { cn } from "@/lib/utils"

function ProgressTrack({
  progress,
  indeterminate,
  tone = "default",
}: {
  progress?: number
  indeterminate?: boolean
  tone?: "default" | "danger" | "success"
}) {
  const barClass =
    tone === "danger"
      ? "bg-destructive"
      : tone === "success"
        ? "bg-emerald-500"
        : "bg-sidebar-primary"

  if (indeterminate) {
    return (
      <div className="h-1 overflow-hidden rounded-full bg-sidebar-border">
        <div
          className={cn("h-full w-1/3 animate-pulse rounded-full", barClass)}
        />
      </div>
    )
  }

  const pct = Math.round(Math.max(0, Math.min(1, progress ?? 0)) * 100)
  return (
    <div className="h-1 overflow-hidden rounded-full bg-sidebar-border">
      <div
        className={cn("h-full rounded-full transition-[width]", barClass)}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

function DownloadCard({ download }: { download: ShellDownload }) {
  const { state } = useSidebar()
  const collapsed = state === "collapsed"
  const tone =
    download.status === "error"
      ? "danger"
      : download.status === "done"
        ? "success"
        : "default"
  const indeterminate =
    download.status === "active" && download.progress == null

  if (collapsed) {
    return (
      <div
        className="flex items-center justify-center rounded-lg bg-sidebar-accent p-2"
        title={download.label}
        data-testid="shell-download-widget"
      >
        <HugeiconsIcon
          icon={Download01Icon}
          strokeWidth={2}
          className={cn(
            "size-4",
            download.status === "error" && "text-destructive",
            download.status === "done" && "text-emerald-500"
          )}
        />
      </div>
    )
  }

  return (
    <div
      className="flex flex-col gap-1.5 rounded-lg border border-sidebar-border bg-sidebar-accent/60 p-2.5"
      data-testid="shell-download-widget"
    >
      <div className="flex items-start gap-2">
        <HugeiconsIcon
          icon={Download01Icon}
          strokeWidth={2}
          className="mt-0.5 size-3.5 shrink-0 text-sidebar-foreground/70"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-sidebar-foreground">
            {download.label}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {download.status === "error"
              ? (download.error ?? "Download failed")
              : download.status === "done"
                ? "Done"
                : (download.detail ?? "Downloading…")}
          </p>
        </div>
      </div>
      <ProgressTrack
        progress={download.progress}
        indeterminate={indeterminate}
        tone={tone}
      />
    </div>
  )
}

function AudioCard({ session }: { session: ShellNowPlaying }) {
  const { state } = useSidebar()
  const collapsed = state === "collapsed"

  if (collapsed) {
    return (
      <div
        className="flex items-center justify-center gap-1 rounded-lg bg-sidebar-accent p-1"
        data-testid="shell-audio-widget"
      >
        {session.onTogglePlay ? (
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            className="size-8"
            aria-label={session.playing ? "Pause" : "Play"}
            onClick={session.onTogglePlay}
          >
            <HugeiconsIcon
              icon={session.playing ? PauseIcon : PlayIcon}
              strokeWidth={2}
            />
          </Button>
        ) : (
          <HugeiconsIcon
            icon={session.playing ? PauseIcon : PlayIcon}
            strokeWidth={2}
            className="size-4"
          />
        )}
      </div>
    )
  }

  return (
    <div
      className="flex flex-col gap-1.5 rounded-lg border border-sidebar-border bg-sidebar-accent/60 p-2.5"
      data-testid="shell-audio-widget"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-sidebar-foreground">
            {session.title}
          </p>
          {session.subtitle ? (
            <p className="truncate text-[11px] text-muted-foreground">
              {session.subtitle}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {session.onTogglePlay ? (
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              className="size-7"
              aria-label={session.playing ? "Pause" : "Play"}
              onClick={session.onTogglePlay}
            >
              <HugeiconsIcon
                icon={session.playing ? PauseIcon : PlayIcon}
                strokeWidth={2}
              />
            </Button>
          ) : null}
          {session.onStop ? (
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              className="size-7"
              aria-label="Stop"
              onClick={session.onStop}
            >
              <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
            </Button>
          ) : null}
        </div>
      </div>
      {session.progress != null ? (
        <ProgressTrack progress={session.progress} />
      ) : session.playing ? (
        <ProgressTrack indeterminate />
      ) : null}
    </div>
  )
}

export function SidebarActivity() {
  const { downloads, nowPlaying } = useShellActivity()
  const open = downloads.length > 0 || nowPlaying != null

  // Keep last content while the dock slides away so it does not blank mid-exit.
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
      variants={shellDockVariants}
      animate={open ? "show" : "hide"}
      transition={easeInOutTransition}
      className="overflow-hidden"
      data-testid="sidebar-activity"
      aria-hidden={!open}
    >
      <motion.div
        variants={shellDockSlideVariants}
        transition={easeInOutTransition}
        className="flex flex-col gap-2 border-t border-sidebar-border p-2 group-data-[collapsible=icon]:items-center"
      >
        {shown.downloads.map((download) => (
          <DownloadCard key={download.id} download={download} />
        ))}
        {shown.nowPlaying ? (
          <AudioCard session={shown.nowPlaying} />
        ) : null}
      </motion.div>
    </motion.div>
  )
}
