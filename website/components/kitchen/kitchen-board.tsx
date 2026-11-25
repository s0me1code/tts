"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { useHelperStatus } from "@/hooks/use-helper-status"
import type { VoiceCard, VoiceInstallInfo } from "@/db/voice-types"
import {
  createHelperJob,
  fetchHardware,
  fetchInstalledModels,
  fetchJobs,
  fetchProcessed,
  formatDeviceLabel,
  formatModelSize,
  helperProcessedAudioUrl,
  installHelperModel,
  setHelperForceCpu,
  stopHelperJob,
  type HardwareSnapshot,
  type HelperJob,
  type HelperProcessedItem,
} from "@/lib/helper"
import { cn } from "@/lib/utils"

export function KitchenBoard({
  voices,
  installByVoiceId,
}: {
  voices: VoiceCard[]
  installByVoiceId: Record<string, VoiceInstallInfo>
}) {
  const { state } = useHelperStatus()
  const [installedModelIds, setInstalledModelIds] = React.useState<Set<string>>(
    () => new Set()
  )
  const [modelsLoading, setModelsLoading] = React.useState(true)
  const [selectedVoiceId, setSelectedVoiceId] = React.useState<string | null>(
    null
  )
  const [text, setText] = React.useState("")
  const [submitError, setSubmitError] = React.useState<string | null>(null)
  const [jobs, setJobs] = React.useState<HelperJob[]>([])
  const [processed, setProcessed] = React.useState<HelperProcessedItem[]>([])
  const [playingId, setPlayingId] = React.useState<string | null>(null)
  const [hardware, setHardware] = React.useState<HardwareSnapshot | null>(null)
  const [installing, setInstalling] = React.useState(false)

  const selectedVoice =
    voices.find((v) => v.id === selectedVoiceId) ?? null
  const installInfo = selectedVoice
    ? (installByVoiceId[selectedVoice.id] ?? null)
    : null
  const modelInstalled = selectedVoice
    ? installedModelIds.has(selectedVoice.modelId)
    : false

  const usableVoices = React.useMemo(() => {
    if (modelsLoading) return voices
    return voices.filter((v) => installedModelIds.has(v.modelId))
  }, [voices, installedModelIds, modelsLoading])

  React.useEffect(() => {
    let cancelled = false
    const controller = new AbortController()

    async function refresh() {
      if (state === "checking") {
        setModelsLoading(true)
        return
      }
      if (state !== "connected") {
        setInstalledModelIds(new Set())
        setHardware(null)
        setJobs([])
        setProcessed([])
        setModelsLoading(false)
        return
      }
      const [installed, hw, jobList, processedList] = await Promise.all([
        fetchInstalledModels(undefined, controller.signal),
        fetchHardware(undefined, controller.signal),
        fetchJobs(undefined, controller.signal),
        fetchProcessed(undefined, controller.signal),
      ])
      if (cancelled) return
      setInstalledModelIds(
        new Set((installed ?? []).map((m) => m.modelId))
      )
      setHardware(hw)
      setJobs(jobList ?? [])
      setProcessed(processedList ?? [])
      setModelsLoading(false)
    }

    void refresh()
    const id = window.setInterval(() => void refresh(), 2000)
    return () => {
      cancelled = true
      controller.abort()
      window.clearInterval(id)
    }
  }, [state])

  async function onInstallModel() {
    if (!selectedVoice) return
    setInstalling(true)
    const result = await installHelperModel(selectedVoice.modelId)
    setInstalling(false)
    if (result.ok) {
      setInstalledModelIds((prev) => new Set(prev).add(selectedVoice.modelId))
    } else {
      setSubmitError(result.error)
    }
  }

  async function onSubmit() {
    setSubmitError(null)
    if (!selectedVoice) {
      setSubmitError("Select a voice first.")
      return
    }
    if (!text.trim()) {
      setSubmitError("Paste some text to process.")
      return
    }
    if (!modelInstalled) {
      setSubmitError("Install the voice model before processing.")
      return
    }
    if (state !== "connected") {
      setSubmitError("Connect the local helper to process text.")
      return
    }
    const result = await createHelperJob({
      text: text.trim(),
      voiceId: selectedVoice.id,
      engineVoiceId: selectedVoice.engineVoiceId,
      modelId: selectedVoice.modelId,
    })
    if (!result.ok) {
      setSubmitError(result.error)
      return
    }
    setJobs((prev) => [result.job, ...prev.filter((j) => j.id !== result.job.id)])
  }

  async function onToggleForceCpu() {
    if (!hardware) return
    const next = await setHelperForceCpu(!hardware.forceCpu)
    if (next) setHardware(next)
  }

  const activeJobs = React.useMemo(
    () => jobs.filter((j) => j.status !== "succeeded"),
    [jobs]
  )
  const playingItem =
    processed.find((p) => p.id === playingId) ?? processed[0] ?? null

  React.useEffect(() => {
    if (playingItem && playingItem.id !== playingId) {
      setPlayingId(playingItem.id)
    }
    if (!playingItem && playingId) {
      setPlayingId(null)
    }
  }, [playingItem, playingId])

  const playingVoiceName =
    voices.find((v) => v.id === playingItem?.voiceId)?.name ?? null

  return (
    <div
      className="-m-6 flex min-h-[calc(100svh-4rem)] flex-col gap-4 p-6 md:flex-row md:gap-0 md:divide-x md:divide-border"
      data-testid="kitchen-board"
    >
      <section
        className="flex min-h-0 flex-1 flex-col gap-3 md:pr-4"
        data-testid="kitchen-voices"
      >
        <h2 className="font-heading text-sm font-medium text-foreground">
          Voices
        </h2>
        <p className="text-xs text-muted-foreground">
          {modelsLoading
            ? "Checking installed models…"
            : state !== "connected"
              ? "Connect the helper to see installed-model voices."
              : `${usableVoices.length} voices ready`}
        </p>
        <div className="min-h-48 flex-1 space-y-2 overflow-y-auto">
          {(state === "connected" ? usableVoices : voices.slice(0, 8)).map(
            (voice) => {
              const ready = installedModelIds.has(voice.modelId)
              return (
                <button
                  key={voice.id}
                  type="button"
                  data-testid={`kitchen-voice-${voice.engineVoiceId}`}
                  onClick={() => setSelectedVoiceId(voice.id)}
                  className={cn(
                    "flex w-full flex-col gap-0.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                    selectedVoiceId === voice.id
                      ? "border-primary bg-muted"
                      : "border-border hover:bg-muted/50"
                  )}
                >
                  <span className="font-medium text-foreground">
                    {voice.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {voice.modelName}
                    {state === "connected"
                      ? ready
                        ? " · installed"
                        : " · needs install"
                      : ""}
                  </span>
                </button>
              )
            }
          )}
        </div>
        {selectedVoice && !modelInstalled && installInfo ? (
          <div
            className="rounded-lg border border-border bg-muted/40 p-3"
            data-testid="kitchen-install-prompt"
          >
            <p className="text-sm font-medium">
              Install {installInfo.modelName}
            </p>
            <p className="text-xs text-muted-foreground">
              Size: {formatModelSize(installInfo.sizeBytes)}
            </p>
            <p className="text-xs text-muted-foreground">
              {installInfo.hardwareRequirements}
            </p>
            <Button
              type="button"
              className="mt-2"
              disabled={installing || state !== "connected"}
              onClick={() => void onInstallModel()}
            >
              {installing ? "Installing…" : `Install ${installInfo.modelName}`}
            </Button>
          </div>
        ) : null}
      </section>

      <section
        className="flex min-h-0 flex-1 flex-col gap-3 md:px-4"
        data-testid="kitchen-source"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-sm font-medium text-foreground">
            Source
          </h2>
          <p
            className="text-xs text-muted-foreground"
            data-testid="kitchen-device"
          >
            {formatDeviceLabel(hardware)}
          </p>
        </div>
        {hardware?.warnings?.length ? (
          <div
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive"
            data-testid="kitchen-hardware-warnings"
          >
            {hardware.warnings.map((w) => (
              <p key={w.code}>{w.message}</p>
            ))}
          </div>
        ) : null}
        <Label htmlFor="kitchen-text" className="sr-only">
          Text to process
        </Label>
        <textarea
          id="kitchen-text"
          data-testid="kitchen-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste text to synthesize…"
          className="min-h-48 flex-1 resize-none rounded-lg border border-border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            data-testid="kitchen-process"
            onClick={() => void onSubmit()}
          >
            Process
          </Button>
          <Button
            type="button"
            variant="outline"
            data-testid="kitchen-force-cpu"
            disabled={state !== "connected" || !hardware}
            onClick={() => void onToggleForceCpu()}
          >
            {hardware?.forceCpu ? "Using CPU (forced)" : "Force CPU"}
          </Button>
        </div>
        {submitError ? (
          <p className="text-sm text-destructive" data-testid="kitchen-error">
            {submitError}
          </p>
        ) : null}
      </section>

      <section
        className="flex min-h-0 flex-1 flex-col gap-3 md:pl-4"
        data-testid="kitchen-queue"
      >
        <div
          className="flex shrink-0 flex-col gap-2 border-b border-border pb-3"
          data-testid="kitchen-player"
        >
          <h2 className="font-heading text-sm font-medium text-foreground">
            Player
          </h2>
          {playingItem ? (
            <>
              <p className="text-sm font-medium text-foreground">
                {playingVoiceName ?? "Processed audio"}
              </p>
              <p className="line-clamp-2 text-xs text-muted-foreground">
                {playingItem.text}
              </p>
              <audio
                key={playingItem.id}
                controls
                className="w-full"
                src={helperProcessedAudioUrl(playingItem.id)}
                data-testid="kitchen-player-audio"
              />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Process text to hear the latest audio here.
            </p>
          )}
        </div>

        <div
          className="flex min-h-0 flex-1 flex-col gap-2 border-b border-border pb-3"
          data-testid="kitchen-latest"
        >
          <h2 className="font-heading text-sm font-medium text-foreground">
            Latest
          </h2>
          <div className="min-h-24 flex-1 space-y-2 overflow-y-auto">
            {processed.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No processed audio yet.
              </p>
            ) : (
              processed.map((item) => {
                const selected = playingItem?.id === item.id
                const voiceName =
                  voices.find((v) => v.id === item.voiceId)?.name ?? null
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`kitchen-latest-${item.id}`}
                    onClick={() => setPlayingId(item.id)}
                    className={cn(
                      "flex w-full flex-col gap-0.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                      selected
                        ? "border-primary bg-muted"
                        : "border-border hover:bg-muted/50"
                    )}
                  >
                    <span className="font-medium text-foreground">
                      {voiceName ?? "Processed"}
                    </span>
                    <span className="line-clamp-2 text-xs text-muted-foreground">
                      {item.text}
                    </span>
                  </button>
                )
              })
            )}
          </div>
        </div>

        <h2 className="font-heading text-sm font-medium text-foreground">
          Queue
        </h2>
        <div className="min-h-32 flex-1 space-y-2 overflow-y-auto">
          {activeJobs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active jobs.</p>
          ) : (
            activeJobs.map((job) => (
              <div
                key={job.id}
                data-testid={`kitchen-job-${job.id}`}
                className="rounded-lg border border-border p-3 text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium capitalize">{job.status}</span>
                  {job.status === "waiting" || job.status === "running" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      data-testid={`kitchen-stop-${job.id}`}
                      onClick={() =>
                        void stopHelperJob(job.id).then((r) => {
                          if (r.ok) {
                            setJobs((prev) =>
                              prev.map((j) =>
                                j.id === r.job.id ? r.job : j
                              )
                            )
                          }
                        })
                      }
                    >
                      Stop
                    </Button>
                  ) : null}
                </div>
                <p className="mt-1 line-clamp-2 text-muted-foreground">
                  {job.text}
                </p>
                {job.deviceName ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {job.computeBackend} · {job.deviceName}
                  </p>
                ) : null}
                {job.error ? (
                  <p className="mt-1 text-xs text-destructive">{job.error}</p>
                ) : null}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  )
}
