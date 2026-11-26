"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { familyLabel, type ContentSource } from "@/lib/sources"

export function KitchenAddChooserAside({
  sites,
  onChoosePick,
  onChooseNewSource,
  onClose,
}: {
  sites: ContentSource[]
  onChoosePick: (source: ContentSource) => void
  onChooseNewSource: () => void
  onClose: () => void
}) {
  const pickSites = sites.filter(
    (s) => s.adapter.family === "api" || s.adapter.family === "scrape"
  )

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      data-testid="kitchen-add-chooser-aside"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="font-heading text-base font-medium text-foreground">
          Add new
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close"
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2">
        <p className="px-2 py-1 text-xs text-muted-foreground">
          Save a novel under a site, or add a new site source.
        </p>
        {pickSites.map((site) => (
          <button
            key={site.id}
            type="button"
            data-testid={`kitchen-add-pick-${site.id}`}
            onClick={() => onChoosePick(site)}
            className="rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted"
          >
            <span className="font-medium text-foreground">
              + New {site.name} pick
            </span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {familyLabel(site.adapter.family)} · search then save
            </span>
          </button>
        ))}
        <div className="my-1 border-t border-border" />
        <button
          type="button"
          data-testid="kitchen-add-new-source"
          onClick={onChooseNewSource}
          className="rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted"
        >
          <span className="font-medium text-foreground">+ New Source</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Add an API or scrape site adapter
          </span>
        </button>
      </div>
    </div>
  )
}
