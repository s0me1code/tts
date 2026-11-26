"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ThumbsUpIcon } from "@hugeicons/core-free-icons"

import {
  toggleTierListVoteAction,
  toggleVoiceVoteAction,
} from "@/app/votes/actions"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { VoteState } from "@/db/votes"

export function VoteButton({
  target,
  targetId,
  initial,
  canVote,
  className,
  stopPropagation,
}: {
  target: "voice" | "tier-list"
  targetId: string
  initial: VoteState | null
  canVote: boolean
  className?: string
  stopPropagation?: boolean
}) {
  const [optimistic, setOptimistic] = React.useState<VoteState | null>(null)
  const [pending, setPending] = React.useState(false)
  const state = optimistic ?? initial

  if (!canVote || !state) {
    return null
  }

  async function onToggle(event: React.MouseEvent) {
    if (stopPropagation) event.stopPropagation()
    const previous = optimistic ?? initial
    if (!previous) return
    setPending(true)
    setOptimistic({
      count: previous.viewerVoted
        ? Math.max(0, previous.count - 1)
        : previous.count + 1,
      viewerVoted: !previous.viewerVoted,
    })
    try {
      const next =
        target === "voice"
          ? await toggleVoiceVoteAction(targetId)
          : await toggleTierListVoteAction(targetId)
      setOptimistic(next)
    } catch {
      setOptimistic(previous)
    } finally {
      setPending(false)
    }
  }

  return (
    <Button
      type="button"
      variant={state.viewerVoted ? "default" : "outline"}
      size="sm"
      disabled={pending}
      onClick={(event) => void onToggle(event)}
      className={cn("gap-1.5", className)}
      data-testid={`vote-${target}-${targetId}`}
      aria-pressed={state.viewerVoted}
    >
      <HugeiconsIcon icon={ThumbsUpIcon} strokeWidth={2} />
      <span>{state.count}</span>
    </Button>
  )
}
