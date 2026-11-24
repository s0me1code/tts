"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"

import { useSetInsetAside } from "@/components/inset-aside"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

const PLACEHOLDER_VOICES = Array.from({ length: 24 }, (_, i) => `voice-${i + 1}`)
const FILTER_ROWS = Array.from({ length: 8 }, (_, i) => `filter-${i + 1}`)

function VoiceCardSkeleton({
  selected,
  onSelect,
}: {
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex flex-col gap-3 rounded-xl p-3 text-left transition-colors",
        "ring-1 ring-transparent hover:bg-muted/60",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        selected && "bg-muted/80 ring-border"
      )}
    >
      <Skeleton className="aspect-square w-full rounded-lg" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3.5 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </button>
  )
}

function FilterCardSkeleton() {
  return (
    <aside className="flex w-60 shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-sm">
      <div className="shrink-0 border-b border-border px-4 py-3">
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-9 w-full rounded-lg" />
        </div>
        {FILTER_ROWS.map((id) => (
          <div key={id} className="flex flex-col gap-2.5">
            <Skeleton className="h-3 w-20" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-8 w-full rounded-lg" />
              <Skeleton className="h-8 w-full rounded-lg" />
              <Skeleton className="h-8 w-4/5 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </aside>
  )
}

function VoiceInspectorSkeleton({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <Skeleton className="h-4 w-28" />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close voice inspector"
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        <Skeleton className="aspect-square w-full shrink-0 rounded-xl" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
        <div className="mt-auto flex flex-col gap-2 pt-4">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      </div>
    </div>
  )
}

export function BrowseVoices() {
  const setAside = useSetInsetAside()
  const [selectedId, setSelectedId] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!selectedId) {
      setAside(null)
      return
    }

    setAside(
      <VoiceInspectorSkeleton onClose={() => setSelectedId(null)} />
    )

    return () => setAside(null)
  }, [selectedId, setAside])

  return (
    <div className="flex min-h-0 flex-1 gap-5 overflow-hidden">
      <FilterCardSkeleton />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden">
        <div className="flex shrink-0 items-center justify-between gap-3">
          <h1 className="font-heading text-base font-medium text-foreground">
            Browse Voices
          </h1>
          <Skeleton className="h-8 w-36 rounded-lg" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {PLACEHOLDER_VOICES.map((id) => (
              <VoiceCardSkeleton
                key={id}
                selected={selectedId === id}
                onSelect={() =>
                  setSelectedId((current) => (current === id ? null : id))
                }
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
