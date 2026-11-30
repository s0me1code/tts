"use client"

import { cn } from "@/lib/utils"

export function FilterTag({
  label,
  selected,
  onToggle,
  testId,
}: {
  label: string
  selected: boolean
  onToggle: () => void
  testId?: string
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      data-testid={testId}
      aria-pressed={selected}
      className={cn(
        "rounded-md px-3 py-1.5 text-sm transition-colors",
        "ring-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        selected
          ? "bg-primary text-primary-foreground ring-primary"
          : "bg-muted/60 text-foreground/80 ring-transparent hover:bg-muted hover:text-foreground"
      )}
    >
      {label}
    </button>
  )
}
