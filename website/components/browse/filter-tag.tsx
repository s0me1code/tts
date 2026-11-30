"use client"

import { cn } from "@/lib/utils"

const tagClassName = (selected: boolean) =>
  cn(
    "rounded-md px-3 py-1.5 text-sm transition-colors",
    "ring-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
    selected
      ? "bg-primary text-primary-foreground ring-primary"
      : "bg-muted/60 text-foreground/80 ring-transparent hover:bg-muted hover:text-foreground"
  )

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
      className={tagClassName(selected)}
    >
      {label}
    </button>
  )
}

export function GroupByTags({
  value,
  onChange,
  options,
  testId,
}: {
  value: string
  onChange: (value: string) => void
  options: readonly { value: string; label: string }[]
  testId?: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Group by"
      className="flex flex-wrap gap-2"
      data-testid={testId}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            data-testid={testId ? `${testId}-${option.value}` : undefined}
            onClick={() => onChange(option.value)}
            className={tagClassName(selected)}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
