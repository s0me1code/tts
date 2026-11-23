"use client"

import { Button, buttonVariants } from "@/components/ui/button"
import { useHelperStatus } from "@/hooks/use-helper-status"
import {
  HELPER_PROTOCOL_URL,
  helperDownloads,
  preferredHelperDownload,
} from "@/lib/helper"
import { cn } from "@/lib/utils"

function openHelper() {
  window.location.href = HELPER_PROTOCOL_URL
}

/** Main-page install / update guidance for the prod helper. */
export function HelperPrompt() {
  const { state, health, expectedVersion } = useHelperStatus()
  const preferred = preferredHelperDownload()
  const downloads = helperDownloads()

  if (state === "checking") {
    return <p>Checking for a local prod helper…</p>
  }

  if (state === "connected") {
    return (
      <p>
        Prod helper connected
        {health?.version ? ` (v${health.version})` : ""}. Ready for local
        processing.
      </p>
    )
  }

  const title =
    state === "outdated"
      ? "Update the TTS helper"
      : state === "dev_only"
        ? "Install the prod helper"
        : "Install the TTS helper"

  const body =
    state === "outdated"
      ? `A helper is running (v${health?.version ?? "?"}), but this site needs v${expectedVersion} or newer.`
      : state === "dev_only"
        ? "A development helper is running. The live site only connects to the packaged prod helper."
        : "No prod helper answered on this machine. Download and install it, then click Open helper if it does not start."

  return (
    <div className="flex max-w-xl flex-col gap-3">
      <div className="flex flex-col gap-1">
        <p className="font-heading text-foreground text-base font-medium">
          {title}
        </p>
        <p>{body}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <a
          href={preferred.href}
          download
          className={cn(buttonVariants({ size: "sm" }))}
        >
          {state === "outdated" ? "Download update" : "Download helper"} (
          {preferred.label})
        </a>
        <Button type="button" size="sm" variant="outline" onClick={openHelper}>
          Open helper
        </Button>
      </div>
      <ul className="list-inside list-disc text-xs">
        {downloads.map((d) => (
          <li key={d.href}>
            <a href={d.href} className="underline underline-offset-2" download>
              {d.label}
            </a>
            {" — "}
            {d.hint}
          </li>
        ))}
      </ul>
    </div>
  )
}
