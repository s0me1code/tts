"use client"

import * as React from "react"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export const VISIBILITY_OPTIONS = [
  { value: "private", label: "Private" },
  { value: "public", label: "Public" },
] as const

export function FilterSelect({
  id,
  value,
  onValueChange,
  options,
  name,
  size = "default",
  "data-testid": testId,
  "aria-label": ariaLabel,
  className,
}: {
  id?: string
  value: string
  onValueChange: (value: string) => void
  options: readonly { value: string; label: string }[]
  /** When set, syncs a hidden input so native form posts still work. */
  name?: string
  size?: "sm" | "default"
  "data-testid"?: string
  "aria-label"?: string
  className?: string
}) {
  const selected = options.find((option) => option.value === value)

  return (
    <>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <Select
        value={value}
        onValueChange={(next) => {
          if (next == null) return
          onValueChange(String(next))
        }}
      >
        <SelectTrigger
          id={id}
          size={size}
          data-testid={testId}
          aria-label={ariaLabel}
          className={className ?? "w-full"}
        >
          <SelectValue placeholder={selected?.label ?? "Select…"}>
            {selected?.label}
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  )
}

/** Controlled-from-defaultValue select for server-action forms (`name` field). */
export function NamedFilterSelect({
  name,
  defaultValue,
  options,
  id,
  size = "default",
  "data-testid": testId,
  className,
}: {
  name: string
  defaultValue: string
  options: readonly { value: string; label: string }[]
  id?: string
  size?: "sm" | "default"
  "data-testid"?: string
  className?: string
}) {
  const [value, setValue] = React.useState(defaultValue)
  return (
    <FilterSelect
      id={id}
      name={name}
      value={value}
      onValueChange={setValue}
      options={options}
      size={size}
      data-testid={testId}
      className={className}
    />
  )
}
