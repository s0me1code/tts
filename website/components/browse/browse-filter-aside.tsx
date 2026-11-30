"use client"

import * as React from "react"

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
  viewAs,
  search,
  filterBy,
  groupBy,
}: {
  testId: string
  activeCount: number
  onClear: () => void
  viewAs?: React.ReactNode
  search: React.ReactNode
  filterBy: React.ReactNode
  groupBy: React.ReactNode
}) {
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid={testId}>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <div className="flex flex-col gap-3">
          {viewAs ? <div className="shrink-0">{viewAs}</div> : null}
          <div className="shrink-0">{search}</div>
          {activeCount > 0 ? (
            <div className="-mt-1 flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-sm text-muted-foreground"
                onClick={onClear}
                data-testid="clear-filters"
              >
                Clear ({activeCount})
              </Button>
            </div>
          ) : null}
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
          </Accordion>
        </div>
      </div>
    </div>
  )
}
