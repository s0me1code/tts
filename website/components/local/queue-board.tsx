"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import { useHelperStatus } from "@/hooks/use-helper-status"
import {
  fetchHardware,
  fetchJobs,
  formatDeviceLabel,
  pauseHelperJobs,
  removeHelperJob,
  resumeHelperJobs,
  retryHelperJob,
  stopHelperJob,
  type HardwareSnapshot,
  type HelperJob,
} from "@/lib/helper"
import { cn } from "@/lib/utils"

function JobRow({
  job,
  onStop,
  onRetry,
  onRemove,
}: {
  job: HelperJob
  onStop?: (jobId: string) => void
  onRetry?: (jobId: string) => void
  onRemove?: (jobId: string) => void
}) {
  const canStop = job.status === "waiting" || job.status === "running"
  const canRetry = job.status === "failed" || job.status === "cancelled"
  const canRemove = job.status !== "succeeded"
  return (
    <div
      data-testid={`queue-job-${job.id}`}
      className="rounded-lg border border-border p-3 text-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium capitalize text-foreground">
          {job.status}
          {job.chapter != null ? ` · ch ${job.chapter}` : ""}
        </span>
        <div className="flex flex-wrap items-center gap-1">
          {canStop && onStop ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-testid={`queue-stop-${job.id}`}
              onClick={() => onStop(job.id)}
            >
              Stop
            </Button>
          ) : null}
          {canRetry && onRetry ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-testid={`queue-retry-${job.id}`}
              onClick={() => onRetry(job.id)}
            >
              Retry
            </Button>
          ) : null}
          {canRemove && onRemove ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-testid={`queue-remove-${job.id}`}
              onClick={() => onRemove(job.id)}
            >
              Remove
            </Button>
          ) : null}
        </div>
      </div>
      <p className="mt-1 line-clamp-2 text-muted-foreground">{job.text}</p>
      {job.wordCount > 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {job.wordCount} words
        </p>
      ) : null}
      {job.deviceName ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {job.computeBackend} · {job.deviceName}
        </p>
      ) : null}
      {job.error ? (
        <p className="mt-1 text-xs text-destructive">{job.error}</p>
      ) : null}
    </div>
  )
}

export function QueueBoard() {
  const { state } = useHelperStatus()
  const [jobs, setJobs] = React.useState<HelperJob[]>([])
  const [paused, setPaused] = React.useState(false)
  const [hardware, setHardware] = React.useState<HardwareSnapshot | null>(null)
  const [loadState, setLoadState] = React.useState<
    "loading" | "ready" | "helper_missing"
  >("loading")

  const refresh = React.useCallback(
    async (signal?: AbortSignal) => {
      if (state === "checking") {
        setLoadState("loading")
        return
      }
      if (state !== "connected") {
        setJobs([])
        setPaused(false)
        setHardware(null)
        setLoadState("helper_missing")
        return
      }
      const [snap, hw] = await Promise.all([
        fetchJobs(undefined, signal),
        fetchHardware(undefined, signal),
      ])
      if (signal?.aborted) return
      setJobs(snap?.jobs ?? [])
      setPaused(snap?.paused ?? false)
      setHardware(hw)
      setLoadState("ready")
    },
    [state]
  )

  React.useEffect(() => {
    const controller = new AbortController()
    void refresh(controller.signal)
    const timer = window.setInterval(() => {
      void refresh()
    }, 1500)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [refresh])

  const running = jobs.find((j) => j.status === "running") ?? null
  const waiting = jobs.filter((j) => j.status === "waiting")
  const recent = jobs.filter(
    (j) => j.status === "failed" || j.status === "cancelled"
  )

  async function onTogglePause() {
    const result = paused ? await resumeHelperJobs() : await pauseHelperJobs()
    if (result.ok) {
      setJobs(result.snapshot.jobs)
      setPaused(result.snapshot.paused)
    }
  }

  async function onStop(jobId: string) {
    const result = await stopHelperJob(jobId)
    if (result.ok) {
      setJobs((prev) =>
        prev.map((j) => (j.id === result.job.id ? result.job : j))
      )
    }
  }

  async function onRetry(jobId: string) {
    const result = await retryHelperJob(jobId)
    if (result.ok) {
      setJobs((prev) =>
        prev.map((j) => (j.id === result.job.id ? result.job : j))
      )
    }
  }

  async function onRemove(jobId: string) {
    const result = await removeHelperJob(jobId)
    if (result.ok) {
      setJobs((prev) => prev.filter((j) => j.id !== result.jobId))
    }
  }

  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden"
      data-testid="queue-board"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3"
        data-testid="queue-toolbar"
      >
        <div className="flex flex-col gap-0.5">
          <h1 className="font-heading text-base font-medium text-foreground">
            Queue
            {paused ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                paused
              </span>
            ) : null}
          </h1>
          <p className="text-sm text-muted-foreground" data-testid="queue-device">
            {loadState === "helper_missing"
              ? "Helper not connected"
              : hardware
                ? formatDeviceLabel(hardware)
                : "Checking helper…"}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          data-testid="queue-pause"
          disabled={loadState !== "ready"}
          onClick={() => void onTogglePause()}
        >
          {paused ? "Resume" : "Pause"}
        </Button>
      </div>

      {loadState === "loading" ? (
        <p
          className="py-12 text-center text-base text-muted-foreground"
          data-testid="queue-loading"
        >
          Loading queue…
        </p>
      ) : loadState === "helper_missing" ? (
        <p
          className="py-12 text-center text-base text-muted-foreground"
          data-testid="queue-helper-missing"
        >
          Connect the local helper to see the processing queue.
        </p>
      ) : (
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto pr-1">
          <section data-testid="queue-now" className="space-y-2">
            <h2 className="font-heading text-sm font-medium text-foreground">
              Now
            </h2>
            {running ? (
              <JobRow
                job={running}
                onStop={(id) => void onStop(id)}
                onRemove={(id) => void onRemove(id)}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                {paused ? "Queue is paused." : "Nothing running."}
              </p>
            )}
          </section>

          <section data-testid="queue-waiting" className="space-y-2">
            <h2 className="font-heading text-sm font-medium text-foreground">
              Waiting ({waiting.length})
            </h2>
            {waiting.length === 0 ? (
              <p className="text-sm text-muted-foreground">No waiting jobs.</p>
            ) : (
              <div className="space-y-2">
                {waiting.map((job) => (
                  <JobRow
                    key={job.id}
                    job={job}
                    onStop={(id) => void onStop(id)}
                    onRemove={(id) => void onRemove(id)}
                  />
                ))}
              </div>
            )}
          </section>

          <section data-testid="queue-recent" className="space-y-2">
            <h2 className="font-heading text-sm font-medium text-foreground">
              Recent
            </h2>
            {recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No failed or cancelled jobs.
              </p>
            ) : (
              <div className={cn("space-y-2")}>
                {recent.map((job) => (
                  <JobRow
                    key={job.id}
                    job={job}
                    onRetry={(id) => void onRetry(id)}
                    onRemove={(id) => void onRemove(id)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
