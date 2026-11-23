"use client"

import { Button, buttonVariants } from "@/components/ui/button"
import { useHelperStatus } from "@/hooks/use-helper-status"
import {
  HELPER_PROTOCOL_URL,
  preferredHelperDownload,
  type HelperConnectionState,
} from "@/lib/helper"
import { cn } from "@/lib/utils"

function labelFor(
  state: HelperConnectionState,
  version: string | null
): string {
  switch (state) {
    case "checking":
      return "Checking helper…"
    case "connected":
      return version ? `Helper connected · v${version}` : "Helper connected"
    case "not_found":
      return "Helper not installed"
    case "dev_only":
      return "Dev helper only — install prod"
    case "outdated":
      return version ? `Helper outdated · v${version}` : "Helper outdated"
  }
}

function dotClass(state: HelperConnectionState): string {
  switch (state) {
    case "checking":
      return "bg-muted-foreground/50"
    case "connected":
      return "bg-emerald-500"
    case "not_found":
    case "dev_only":
    case "outdated":
      return "bg-destructive"
  }
}

function openHelper() {
  window.location.href = HELPER_PROTOCOL_URL
}

/** Header: prod helper connection / install / update actions. */
export function HelperStatus() {
  const { state, health } = useHelperStatus()
  const download = preferredHelperDownload()
  const needsAction =
    state === "not_found" || state === "dev_only" || state === "outdated"

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <div
        className="inline-flex h-8 items-center gap-2 rounded-lg border border-border px-2.5 text-xs"
        aria-live="polite"
        aria-label={labelFor(state, health?.version ?? null)}
      >
        <span
          className={cn("size-2 shrink-0 rounded-full", dotClass(state))}
          aria-hidden
        />
        {labelFor(state, health?.version ?? null)}
      </div>
      {needsAction ? (
        <>
          <a
            href={download.href}
            download
            className={cn(buttonVariants({ size: "sm" }))}
          >
            {state === "outdated" ? "Update helper" : "Install helper"}
          </a>
          <Button type="button" size="sm" variant="outline" onClick={openHelper}>
            Open helper
          </Button>
        </>
      ) : null}
    </div>
  )
}
