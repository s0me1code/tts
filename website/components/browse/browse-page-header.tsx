"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import { FilterIcon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"

export function BrowsePageHeader({
  title,
  countLabel,
  filterOpen,
  onFilterClick,
  activeFilterCount,
  filterTestId = "browse-filter-button",
}: {
  title: string
  countLabel: string
  filterOpen: boolean
  onFilterClick: () => void
  activeFilterCount: number
  filterTestId?: string
}) {
  return (
    <div className="flex shrink-0 items-center gap-2 pb-3">
      <Button
        type="button"
        variant={filterOpen ? "secondary" : "outline"}
        size="icon-sm"
        className="relative shrink-0"
        onClick={onFilterClick}
        aria-pressed={filterOpen}
        aria-label="Filter"
        data-testid={filterTestId}
      >
        <HugeiconsIcon icon={FilterIcon} strokeWidth={2} />
        {activeFilterCount > 0 ? (
          <span
            className="absolute -top-1 -right-1 flex min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[10px] leading-4 font-medium text-background tabular-nums"
            data-testid={`${filterTestId}-count`}
          >
            {activeFilterCount}
          </span>
        ) : null}
      </Button>
      <div className="flex min-w-0 flex-1 flex-row items-baseline gap-2">
        <h1 className="font-heading text-base font-medium text-foreground">
          {title}
        </h1>
        <p className="text-base text-muted-foreground">{countLabel}</p>
      </div>
    </div>
  )
}
