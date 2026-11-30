"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Download01Icon, Tick02Icon } from "@hugeicons/core-free-icons"

import {
  useShellActivity,
  type ShellDownload,
} from "@/components/shell-activity/shell-activity"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

function aggregateProgress(downloads: ShellDownload[]): {
  progress: number
  known: boolean
} {
  if (downloads.length === 0) return { progress: 0, known: true }
  if (downloads.every((d) => d.status === "done")) {
    return { progress: 1, known: true }
  }
  const active = downloads.filter((d) => d.status === "active")
  const pool = active.length > 0 ? active : downloads
  let knownCount = 0
  let sum = 0
  for (const d of pool) {
    if (d.status === "done") {
      sum += 1
      knownCount += 1
      continue
    }
    if (typeof d.progress === "number") {
      sum += d.progress
      knownCount += 1
    }
  }
  if (knownCount === 0) return { progress: 0, known: false }
  return {
    progress: Math.max(0, Math.min(1, sum / pool.length)),
    known: knownCount === pool.length,
  }
}

function statusLabel(download: ShellDownload): string {
  if (download.status === "error") {
    return download.error ?? "Failed"
  }
  if (download.status === "done") return "Done · 100%"
  if (typeof download.progress === "number") {
    return `${Math.round(download.progress * 100)}%`
  }
  return "Starting…"
}

/**
 * Circular progress via SVG pathLength=100 + stroke-dashoffset.
 * Deterministic % when known; otherwise a short arc that spins.
 */
function ProgressRing({
  progress,
  known,
  failed,
  done,
}: {
  progress: number
  known: boolean
  failed: boolean
  done: boolean
}) {
  const strokeClass = failed
    ? "stroke-destructive"
    : done
      ? "stroke-emerald-500"
      : "stroke-primary"

  if (!known && !failed && !done) {
    return (
      <svg
        viewBox="0 0 32 32"
        className="absolute inset-0 size-full animate-spin"
        aria-hidden
      >
        <circle
          cx="16"
          cy="16"
          r="13"
          fill="none"
          pathLength={100}
          className="stroke-border"
          strokeWidth="2.5"
        />
        <circle
          cx="16"
          cy="16"
          r="13"
          fill="none"
          pathLength={100}
          strokeWidth="2.5"
          strokeLinecap="round"
          className={strokeClass}
          strokeDasharray="28 72"
          strokeDashoffset={0}
        />
      </svg>
    )
  }

  const filled = Math.round(Math.max(0, Math.min(1, progress)) * 100)

  return (
    <svg
      viewBox="0 0 32 32"
      className="absolute inset-0 size-full -rotate-90"
      aria-hidden
    >
      <circle
        cx="16"
        cy="16"
        r="13"
        fill="none"
        pathLength={100}
        className="stroke-border"
        strokeWidth="2.5"
      />
      <circle
        cx="16"
        cy="16"
        r="13"
        fill="none"
        pathLength={100}
        strokeWidth="2.5"
        strokeLinecap="round"
        className={cn(
          strokeClass,
          "transition-[stroke-dashoffset] duration-300 ease-out"
        )}
        strokeDasharray={100}
        strokeDashoffset={100 - filled}
      />
    </svg>
  )
}

/** Header control beside Connect: circular progress ring + % + dialog. */
export function ShellDownloads() {
  const { downloads, dismissDownload } = useShellActivity()
  const [open, setOpen] = React.useState(false)

  if (downloads.length === 0) return null

  const failed = downloads.some((d) => d.status === "error")
  const done = downloads.every((d) => d.status === "done")
  const { progress, known } = aggregateProgress(downloads)
  const pct = Math.round(progress * 100)

  const tooltip =
    downloads.length === 1
      ? `${downloads[0]!.label} · ${statusLabel(downloads[0]!)}`
      : known
        ? `${downloads.length} downloads · ${pct}%`
        : `${downloads.length} downloads`

  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              data-testid="shell-download-widget"
              aria-label={tooltip}
              title={tooltip}
              onClick={() => setOpen(true)}
              className={cn(
                "relative inline-flex size-9 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors",
                "hover:bg-muted/60 hover:text-foreground",
                failed && "text-destructive",
                done && "text-emerald-600"
              )}
            />
          }
        >
          <ProgressRing
            progress={progress}
            known={known}
            failed={failed}
            done={done}
          />
          {done && !failed ? (
            <HugeiconsIcon
              icon={Tick02Icon}
              strokeWidth={2}
              className="relative size-3.5"
            />
          ) : failed ? (
            <HugeiconsIcon
              icon={Download01Icon}
              strokeWidth={2}
              className="relative size-3.5"
            />
          ) : known ? (
            <span className="relative text-[9px] font-semibold tabular-nums leading-none tracking-tight">
              {pct}%
            </span>
          ) : (
            <HugeiconsIcon
              icon={Download01Icon}
              strokeWidth={2}
              className="relative size-3.5"
            />
          )}
        </TooltipTrigger>
        <TooltipContent side="bottom">{tooltip}</TooltipContent>
      </Tooltip>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="shell-download-dialog">
          <DialogHeader>
            <DialogTitle>Downloads</DialogTitle>
            <DialogDescription>
              Model installs and other helper downloads on this session.
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-3">
            {downloads.map((download) => {
              const rowKnown = typeof download.progress === "number"
              const rowProgress =
                download.status === "done"
                  ? 1
                  : rowKnown
                    ? download.progress!
                    : 0
              const rowPct = Math.round(rowProgress * 100)
              return (
                <li
                  key={download.id}
                  className="rounded-xl border border-border p-3"
                  data-testid={`shell-download-row-${download.id}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {download.label}
                      </p>
                      {download.detail ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {download.detail}
                        </p>
                      ) : null}
                      <p
                        className={cn(
                          "mt-1 text-xs tabular-nums",
                          download.status === "error"
                            ? "text-destructive"
                            : "text-muted-foreground"
                        )}
                      >
                        {statusLabel(download)}
                      </p>
                    </div>
                    {(download.status === "error" ||
                      download.status === "done") && (
                      <button
                        type="button"
                        className="shrink-0 text-xs text-muted-foreground underline-offset-2 hover:underline"
                        onClick={() => dismissDownload(download.id)}
                      >
                        Dismiss
                      </button>
                    )}
                  </div>
                  <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                    {download.status === "active" && !rowKnown ? (
                      <div className="absolute inset-y-0 w-1/3 animate-[download-indeterminate_1.2s_ease-in-out_infinite] rounded-full bg-primary" />
                    ) : (
                      <div
                        className={cn(
                          "h-full rounded-full transition-[width] duration-300 ease-out",
                          download.status === "error"
                            ? "bg-destructive"
                            : download.status === "done"
                              ? "bg-emerald-500"
                              : "bg-primary"
                        )}
                        style={{ width: `${rowPct}%` }}
                      />
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  )
}
