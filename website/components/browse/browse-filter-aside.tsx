"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"

export function BrowseFilterAside({
  testId,
  activeCount,
  onClear,
  onClose,
  filterBy,
  groupBy,
  viewAs,
}: {
  testId: string
  activeCount: number
  onClear: () => void
  onClose: () => void
  filterBy: React.ReactNode
  groupBy: React.ReactNode
  viewAs: React.ReactNode
}) {
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid={testId}>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <h2 className="font-heading text-base font-medium text-foreground">
            Filters
          </h2>
          {activeCount > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 shrink-0 px-2.5 text-sm"
              onClick={onClear}
              data-testid="clear-filters"
            >
              Clear ({activeCount})
            </Button>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close filters"
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <Accordion multiple defaultValue={["filter-by"]}>
          <AccordionItem value="filter-by">
            <AccordionTrigger>Filter by</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
              {filterBy}
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="group-by">
            <AccordionTrigger>Group by</AccordionTrigger>
            <AccordionContent>{groupBy}</AccordionContent>
          </AccordionItem>
          <AccordionItem value="view-as">
            <AccordionTrigger>View as</AccordionTrigger>
            <AccordionContent>{viewAs}</AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </div>
  )
}

export function ViewAsListOnly() {
  return (
    <fieldset>
      <legend className="sr-only">View as</legend>
      <div
        role="radiogroup"
        aria-label="View as"
        className="grid grid-cols-1 gap-2"
      >
        <button
          type="button"
          role="radio"
          aria-checked
          className="rounded-lg border border-foreground bg-foreground px-3 py-2 text-sm text-background"
        >
          List
        </button>
      </div>
    </fieldset>
  )
}
