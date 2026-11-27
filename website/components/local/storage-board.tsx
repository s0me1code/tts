"use client"

import * as React from "react"
import Link from "next/link"
import { motion } from "motion/react"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Cancel01Icon,
  Delete02Icon,
  FolderOpenIcon,
} from "@hugeicons/core-free-icons"

import { useSetInsetAside } from "@/components/inset-aside"
import { Button } from "@/components/ui/button"
import type { CatalogModel } from "@/db/voices"
import { useHelperStatus } from "@/hooks/use-helper-status"
import { easeInOutTransition } from "@/lib/animation"
import {
  deleteProcessed,
  deleteStorageVoiceSample,
  fetchInstalledModels,
  fetchStorageProcessed,
  fetchStorageSummary,
  fetchStorageVoiceSamples,
  formatModelSize,
  uninstallHelperModel,
  type StorageProcessedItem,
  type StorageSummary,
  type StorageVoiceSample,
} from "@/lib/helper"
import {
  formatDuration,
  processedItemTitle,
  relativeDayLabel,
} from "@/lib/processed-title"
import { listSources, loadUserSources } from "@/lib/sources"
import { cn } from "@/lib/utils"

type KindKey = "audio" | "text" | "models" | "voice-samples"

type FocusKind = KindKey | null

type Selected =
  | { type: "processed"; id: string }
  | { type: "sample"; key: string }
  | { type: "model"; id: string }
  | null

type InstalledCatalogModel = CatalogModel & { installedAt: string }

type ActivityItem =
  | {
      type: "processed"
      id: string
      sortAt: number
      item: StorageProcessedItem
    }
  | {
      type: "sample"
      id: string
      sortAt: number
      sample: StorageVoiceSample
    }
  | {
      type: "model"
      id: string
      sortAt: number
      model: InstalledCatalogModel
    }

const KIND_META: Record<KindKey, { label: string; hint: string }> = {
  audio: {
    label: "Audio",
    hint: "Processed chapter audio on this machine",
  },
  text: {
    label: "Text",
    hint: "Fetched chapter text kept with runs",
  },
  models: {
    label: "Models",
    hint: "Installed TTS weights",
  },
  "voice-samples": {
    label: "Samples",
    hint: "Cached voice preview clips",
  },
}

function shortVoiceId(voiceId: string): string {
  if (voiceId.length <= 10) return voiceId
  return `${voiceId.slice(0, 6)}…`
}

function KindCard({
  kind,
  bytes,
  totalBytes,
  countLabel,
  focused,
  index,
  onSelect,
}: {
  kind: KindKey
  bytes: number
  totalBytes: number
  countLabel: string
  focused: boolean
  index: number
  onSelect: () => void
}) {
  const meta = KIND_META[kind]
  const pct =
    totalBytes > 0 ? Math.round((bytes / totalBytes) * 100) : bytes > 0 ? 100 : 0
  const inner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">
          {meta.label}
        </p>
        <span className="text-xs text-muted-foreground tabular-nums">{pct}%</span>
      </div>
      <p className="mt-3 font-heading text-3xl font-medium tracking-tight text-foreground tabular-nums">
        {formatModelSize(bytes)}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{countLabel}</p>
      <div className="mt-4 h-1 overflow-hidden rounded-full bg-muted">
        <motion.div
          className="h-full rounded-full bg-foreground/70"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ ...easeInOutTransition, delay: index * 0.05 }}
        />
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{meta.hint}</p>
    </>
  )

  return (
    <motion.button
      type="button"
      data-testid={`storage-kind-${kind}`}
      aria-pressed={focused}
      onClick={onSelect}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...easeInOutTransition, delay: index * 0.04 }}
      className={cn(
        "flex flex-col rounded-2xl border bg-card p-4 text-left transition-[border-color,background-color,transform]",
        focused
          ? "border-foreground/40 ring-1 ring-foreground/15"
          : "border-border hover:border-foreground/25"
      )}
    >
      {inner}
    </motion.button>
  )
}

function ModelAside({
  model,
  onClose,
  onUninstalled,
}: {
  model: InstalledCatalogModel
  onClose: () => void
  onUninstalled: (modelId: string) => void
}) {
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function onUninstall() {
    setBusy(true)
    setError(null)
    const result = await uninstallHelperModel(model.id)
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onUninstalled(model.id)
    onClose()
  }

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="storage-aside">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="font-heading text-base font-medium text-foreground">
          Model
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close"
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <div>
          <p className="font-heading text-xl font-medium text-foreground">
            {model.name}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {model.engine} · {formatModelSize(model.sizeBytes)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Installed {relativeDayLabel(model.installedAt)}
          </p>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="mt-auto flex flex-col gap-2 pt-4">
          <Link
            href="/local/models"
            data-testid="storage-open-models"
            className="inline-flex h-9 items-center justify-center rounded-xl border border-border bg-background px-3 text-sm hover:bg-muted"
          >
            Open Models page
          </Link>
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            data-testid="storage-uninstall-model"
            onClick={() => void onUninstall()}
          >
            {busy ? "Uninstalling…" : `Uninstall ${model.name}`}
          </Button>
        </div>
      </div>
    </div>
  )
}

function ProcessedAside({
  item,
  title,
  onClose,
  onDeleted,
}: {
  item: StorageProcessedItem
  title: string
  onClose: () => void
  onDeleted: (id: string) => void
}) {
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function onDelete() {
    setBusy(true)
    setError(null)
    const result = await deleteProcessed(item.id)
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onDeleted(item.id)
    onClose()
  }

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="storage-aside">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="font-heading text-base font-medium text-foreground">
          Local file
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close"
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <div>
          <p className="font-heading text-xl font-medium text-foreground">
            {title}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatModelSize(item.sizeBytes)} · {item.wordCount.toLocaleString()}{" "}
            words · {formatDuration(item.durationSeconds)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {relativeDayLabel(item.finishedAt)}
            {item.computeBackend ? ` · ${item.computeBackend}` : ""}
          </p>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="mt-auto flex flex-col gap-2 pt-4">
          <Link
            href={`/processed/${item.id}`}
            data-testid="storage-open-detail"
            className="inline-flex h-9 items-center justify-center rounded-xl border border-border bg-background px-3 text-sm hover:bg-muted"
          >
            Open in Processed
          </Link>
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            data-testid="storage-delete-processed"
            onClick={() => void onDelete()}
          >
            {busy ? "Deleting…" : "Delete local copy"}
          </Button>
        </div>
      </div>
    </div>
  )
}

function SampleAside({
  sample,
  onClose,
  onCleared,
}: {
  sample: StorageVoiceSample
  onClose: () => void
  onCleared: (key: string) => void
}) {
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const key = `${sample.voiceId}:${sample.kind}`

  async function onClear() {
    setBusy(true)
    setError(null)
    const result = await deleteStorageVoiceSample(sample.voiceId, sample.kind)
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onCleared(key)
    onClose()
  }

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="storage-aside">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="font-heading text-base font-medium text-foreground">
          Voice sample
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close"
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <div>
          <p className="font-heading text-xl font-medium capitalize text-foreground">
            {sample.kind} sample
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatModelSize(sample.sizeBytes)} · voice {shortVoiceId(sample.voiceId)}
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            Local cache only. Clearing does not remove the catalog clip; play
            can reinstall.
          </p>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="mt-auto flex flex-col gap-2 pt-4">
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            data-testid="storage-clear-sample"
            onClick={() => void onClear()}
          >
            {busy ? "Clearing…" : "Clear from this device"}
          </Button>
        </div>
      </div>
    </div>
  )
}

function ActivityCard({
  title,
  subtitle,
  sizeLabel,
  selected,
  testId,
  index,
  onSelect,
  onOpen,
  onRemove,
  removeLabel,
}: {
  title: string
  subtitle: string
  sizeLabel: string
  selected: boolean
  testId: string
  index: number
  onSelect: () => void
  onOpen?: () => void
  onRemove: () => void
  removeLabel: string
}) {
  return (
    <motion.div
      data-testid={testId}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...easeInOutTransition, delay: Math.min(index, 10) * 0.03 }}
      className={cn(
        "flex h-full min-h-28 flex-col rounded-2xl border p-4 transition-colors",
        selected
          ? "border-foreground/35 bg-muted/60"
          : "border-border bg-card/40 hover:bg-muted/40"
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        className="min-w-0 flex-1 text-left"
      >
        <p className="line-clamp-2 font-medium text-foreground">{title}</p>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
          {subtitle}
        </p>
      </button>
      <div className="mt-3 flex items-center gap-2 border-t border-border/60 pt-3">
        <span className="min-w-0 flex-1 text-sm tabular-nums text-muted-foreground">
          {sizeLabel}
        </span>
        {onOpen ? (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Open"
            onClick={onOpen}
          >
            <HugeiconsIcon icon={FolderOpenIcon} strokeWidth={2} />
          </Button>
        ) : null}
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={removeLabel}
          onClick={onRemove}
        >
          <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
        </Button>
      </div>
    </motion.div>
  )
}

export function StorageBoard({ catalog }: { catalog: CatalogModel[] }) {
  const { state } = useHelperStatus()
  const setAside = useSetInsetAside()
  const [summary, setSummary] = React.useState<StorageSummary | null>(null)
  const [processed, setProcessed] = React.useState<StorageProcessedItem[]>([])
  const [samples, setSamples] = React.useState<StorageVoiceSample[]>([])
  const [models, setModels] = React.useState<InstalledCatalogModel[]>([])
  const [focus, setFocus] = React.useState<FocusKind>(null)
  const [selected, setSelected] = React.useState<Selected>(null)
  const [loadState, setLoadState] = React.useState<
    "loading" | "ready" | "helper_missing"
  >("loading")
  const [sourceNameById, setSourceNameById] = React.useState<
    Record<string, string>
  >({})

  React.useEffect(() => {
    const user = loadUserSources()
    const map: Record<string, string> = {}
    for (const source of listSources(user)) {
      map[source.id] = source.name
    }
    setSourceNameById(map)
  }, [])

  const refresh = React.useCallback(
    async (signal?: AbortSignal) => {
      if (state === "checking") {
        setLoadState("loading")
        return
      }
      if (state !== "connected") {
        setSummary(null)
        setProcessed([])
        setSamples([])
        setModels([])
        setLoadState("helper_missing")
        return
      }
      setLoadState("loading")
      const [sum, runs, voiceSamples, installed] = await Promise.all([
        fetchStorageSummary(undefined, signal),
        fetchStorageProcessed(undefined, signal),
        fetchStorageVoiceSamples(undefined, signal),
        fetchInstalledModels(undefined, signal),
      ])
      if (signal?.aborted) return
      setSummary(sum)
      setProcessed(runs ?? [])
      setSamples(voiceSamples ?? [])
      const byId = new Map(catalog.map((m) => [m.id, m]))
      const nextModels: InstalledCatalogModel[] = []
      for (const row of installed ?? []) {
        const meta = byId.get(row.modelId)
        if (!meta) continue
        nextModels.push({ ...meta, installedAt: row.installedAt })
      }
      nextModels.sort((a, b) => b.installedAt.localeCompare(a.installedAt))
      setModels(nextModels)
      setLoadState("ready")
    },
    [state, catalog]
  )

  React.useEffect(() => {
    const controller = new AbortController()
    void refresh(controller.signal)
    return () => controller.abort()
  }, [refresh])

  const activity = React.useMemo(() => {
    const rows: ActivityItem[] = []
    for (const item of processed) {
      const t = item.finishedAt ? Date.parse(item.finishedAt) : 0
      rows.push({
        type: "processed",
        id: item.id,
        sortAt: Number.isFinite(t) ? t : 0,
        item,
      })
    }
    for (const sample of samples) {
      const modified =
        sample.modifiedAt != null ? sample.modifiedAt * 1000 : 0
      rows.push({
        type: "sample",
        id: `${sample.voiceId}:${sample.kind}`,
        sortAt: modified,
        sample,
      })
    }
    for (const model of models) {
      const t = Date.parse(model.installedAt)
      rows.push({
        type: "model",
        id: model.id,
        sortAt: Number.isFinite(t) ? t : 0,
        model,
      })
    }
    rows.sort((a, b) => b.sortAt - a.sortAt)
    return rows
  }, [processed, samples, models])

  const visibleActivity = React.useMemo(() => {
    if (focus === "audio" || focus === "text") {
      return activity.filter((row) => row.type === "processed")
    }
    if (focus === "voice-samples") {
      return activity.filter((row) => row.type === "sample")
    }
    if (focus === "models") {
      return activity.filter((row) => row.type === "model")
    }
    return activity.slice(0, 24)
  }, [activity, focus])

  const selectedProcessed =
    selected?.type === "processed"
      ? (processed.find((i) => i.id === selected.id) ?? null)
      : null
  const selectedSample =
    selected?.type === "sample"
      ? (samples.find((s) => `${s.voiceId}:${s.kind}` === selected.key) ?? null)
      : null
  const selectedModel =
    selected?.type === "model"
      ? (models.find((m) => m.id === selected.id) ?? null)
      : null

  React.useEffect(() => {
    if (selectedProcessed) {
      const title = processedItemTitle(selectedProcessed, {
        sourceName: selectedProcessed.sourceId
          ? sourceNameById[selectedProcessed.sourceId]
          : null,
      })
      setAside(
        <ProcessedAside
          key={selectedProcessed.id}
          item={selectedProcessed}
          title={title}
          onClose={() => setSelected(null)}
          onDeleted={(id) => {
            setProcessed((prev) => prev.filter((p) => p.id !== id))
            void refresh()
          }}
        />
      )
      return () => setAside(null)
    }
    if (selectedSample) {
      const key = `${selectedSample.voiceId}:${selectedSample.kind}`
      setAside(
        <SampleAside
          key={key}
          sample={selectedSample}
          onClose={() => setSelected(null)}
          onCleared={() => {
            setSamples((prev) =>
              prev.filter((s) => `${s.voiceId}:${s.kind}` !== key)
            )
            void refresh()
          }}
        />
      )
      return () => setAside(null)
    }
    if (selectedModel) {
      setAside(
        <ModelAside
          key={selectedModel.id}
          model={selectedModel}
          onClose={() => setSelected(null)}
          onUninstalled={(modelId) => {
            setModels((prev) => prev.filter((m) => m.id !== modelId))
            void refresh()
          }}
        />
      )
      return () => setAside(null)
    }
    setAside(null)
    return () => setAside(null)
  }, [
    selectedProcessed,
    selectedSample,
    selectedModel,
    setAside,
    refresh,
    sourceNameById,
  ])

  const counts: Record<KindKey, string> = {
    audio: `${processed.length} item${processed.length === 1 ? "" : "s"}`,
    text: summary ? "Bundled with runs" : "—",
    models: `${models.length} installed`,
    "voice-samples": `${samples.length} cached`,
  }

  return (
    <div
      className="relative min-h-0 flex-1 overflow-y-auto"
      data-testid="storage-board"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-70 [background-image:radial-gradient(oklch(0.7_0.04_80)_0.6px,transparent_0.7px)] [background-size:14px_14px] dark:opacity-30"
      />

      <div className="flex w-full min-w-0 flex-col gap-8 pb-8">
        <header className="flex flex-wrap items-end justify-between gap-3 pt-1">
          <div>
            <h1 className="font-heading text-2xl font-medium tracking-tight text-foreground">
              Storage
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              What this computer is holding for TTS — not the cloud library.
            </p>
          </div>
          {summary && loadState === "ready" ? (
            <p
              className="font-heading text-lg tabular-nums text-foreground"
              data-testid="storage-space-strip"
            >
              {formatModelSize(summary.totalBytes)}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                on disk
              </span>
            </p>
          ) : null}
        </header>

        {loadState === "loading" ? (
          <p
            className="py-16 text-center text-base text-muted-foreground"
            data-testid="storage-loading"
          >
            Checking local storage…
          </p>
        ) : loadState === "helper_missing" ? (
          <p
            className="py-16 text-center text-base text-muted-foreground"
            data-testid="storage-helper-missing"
          >
            Connect the local helper to see disk inventory.
          </p>
        ) : (
          <>
            <section
              className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
              data-testid="storage-kind-grid"
            >
              {(
                ["audio", "text", "models", "voice-samples"] as const
              ).map((kind, index) => (
                <KindCard
                  key={kind}
                  kind={kind}
                  index={index}
                  bytes={summary?.byKind[kind] ?? 0}
                  totalBytes={summary?.totalBytes ?? 0}
                  countLabel={counts[kind]}
                  focused={focus === kind}
                  onSelect={() =>
                    setFocus((current) => (current === kind ? null : kind))
                  }
                />
              ))}
            </section>

            <section className="space-y-3" data-testid="storage-latest">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-heading text-base font-medium text-foreground">
                  Latest
                </h2>
                {focus ? (
                  <button
                    type="button"
                    className="text-sm text-muted-foreground hover:text-foreground"
                    onClick={() => setFocus(null)}
                  >
                    Show all
                  </button>
                ) : null}
              </div>

              {visibleActivity.length === 0 ? (
                <p
                  className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground"
                  data-testid="storage-empty"
                >
                  Nothing stored locally yet.
                </p>
              ) : (
                <div
                  className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
                  data-testid="storage-list"
                >
                  {visibleActivity.map((row, index) => {
                    if (row.type === "model") {
                      const selectedRow =
                        selected?.type === "model" && selected.id === row.model.id
                      return (
                        <ActivityCard
                          key={row.id}
                          testId={`storage-model-${row.model.id}`}
                          index={index}
                          title={row.model.name}
                          subtitle={`${row.model.engine} · installed ${relativeDayLabel(row.model.installedAt)}`}
                          sizeLabel={formatModelSize(row.model.sizeBytes)}
                          selected={selectedRow}
                          onSelect={() =>
                            setSelected((cur) =>
                              cur?.type === "model" && cur.id === row.model.id
                                ? null
                                : { type: "model", id: row.model.id }
                            )
                          }
                          onOpen={() => {
                            window.location.href = "/local/models"
                          }}
                          removeLabel="Uninstall model"
                          onRemove={() => {
                            void uninstallHelperModel(row.model.id).then((r) => {
                              if (r.ok) {
                                setModels((prev) =>
                                  prev.filter((m) => m.id !== row.model.id)
                                )
                                if (
                                  selected?.type === "model" &&
                                  selected.id === row.model.id
                                ) {
                                  setSelected(null)
                                }
                                void refresh()
                              }
                            })
                          }}
                        />
                      )
                    }
                    if (row.type === "processed") {
                      const title = processedItemTitle(row.item, {
                        sourceName: row.item.sourceId
                          ? sourceNameById[row.item.sourceId]
                          : null,
                      })
                      const selectedRow =
                        selected?.type === "processed" &&
                        selected.id === row.item.id
                      return (
                        <ActivityCard
                          key={row.id}
                          testId={`storage-processed-${row.item.id}`}
                          index={index}
                          title={title}
                          subtitle={`${relativeDayLabel(row.item.finishedAt)} · ${row.item.wordCount.toLocaleString()} words · ${formatDuration(row.item.durationSeconds)}`}
                          sizeLabel={formatModelSize(row.item.sizeBytes)}
                          selected={selectedRow}
                          onSelect={() =>
                            setSelected((cur) =>
                              cur?.type === "processed" &&
                              cur.id === row.item.id
                                ? null
                                : { type: "processed", id: row.item.id }
                            )
                          }
                          onOpen={() => {
                            window.location.href = `/processed/${row.item.id}`
                          }}
                          removeLabel="Delete local copy"
                          onRemove={() => {
                            void deleteProcessed(row.item.id).then((r) => {
                              if (r.ok) {
                                setProcessed((prev) =>
                                  prev.filter((p) => p.id !== row.item.id)
                                )
                                if (
                                  selected?.type === "processed" &&
                                  selected.id === row.item.id
                                ) {
                                  setSelected(null)
                                }
                                void refresh()
                              }
                            })
                          }}
                        />
                      )
                    }

                    const key = `${row.sample.voiceId}:${row.sample.kind}`
                    const selectedRow =
                      selected?.type === "sample" && selected.key === key
                    return (
                      <ActivityCard
                        key={row.id}
                        testId={`storage-sample-${row.sample.voiceId}-${row.sample.kind}`}
                        index={index}
                        title={`${row.sample.kind[0]!.toUpperCase()}${row.sample.kind.slice(1)} sample`}
                        subtitle={`Voice ${shortVoiceId(row.sample.voiceId)} · cached locally`}
                        sizeLabel={formatModelSize(row.sample.sizeBytes)}
                        selected={selectedRow}
                        onSelect={() =>
                          setSelected((cur) =>
                            cur?.type === "sample" && cur.key === key
                              ? null
                              : { type: "sample", key }
                          )
                        }
                        removeLabel="Clear local sample"
                        onRemove={() => {
                          void deleteStorageVoiceSample(
                            row.sample.voiceId,
                            row.sample.kind
                          ).then((r) => {
                            if (r.ok) {
                              setSamples((prev) =>
                                prev.filter(
                                  (s) => `${s.voiceId}:${s.kind}` !== key
                                )
                              )
                              if (
                                selected?.type === "sample" &&
                                selected.key === key
                              ) {
                                setSelected(null)
                              }
                              void refresh()
                            }
                          })
                        }}
                      />
                    )
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
