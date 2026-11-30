"use client"

import * as React from "react"
import { motion } from "motion/react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon, PauseIcon, PlayIcon } from "@hugeicons/core-free-icons"

import {
  useShellActivity,
  type ShellNowPlaying,
} from "@/components/shell-activity/shell-activity"
import { Button } from "@/components/ui/button"
import {
  easeInOutTransition,
  headerActivityVariants,
} from "@/lib/animation"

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

/** Center header: now-playing only (downloads sit beside Connect). */
export function HeaderActivity() {
  const { nowPlaying } = useShellActivity()
  const open = nowPlaying != null

  const snapshotRef = React.useRef<ShellNowPlaying | null>(nowPlaying)
  if (open) {
    snapshotRef.current = nowPlaying
  }
  const shown = open ? nowPlaying : snapshotRef.current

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
      {shown ? <HeaderAudioPill session={shown} /> : null}
    </motion.div>
  )
}
