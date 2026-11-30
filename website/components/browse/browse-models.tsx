"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { motion } from "motion/react"

import {
  BrowseFilterAside,
  ViewAsListOnly,
} from "@/components/browse/browse-filter-aside"
import { BrowsePageHeader } from "@/components/browse/browse-page-header"
import { FilterTag } from "@/components/browse/filter-tag"
import { useSetFilterAside } from "@/components/filter-aside"
import { useSetInsetAside } from "@/components/inset-aside"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { FilterSelect } from "@/components/ui/filter-select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useHelperStatus } from "@/hooks/use-helper-status"
import type { CatalogModel } from "@/db/voices"
import { easeInOutTransition } from "@/lib/animation"
import { engineLabel } from "@/lib/browse-filter-facets"
import { groupByEngine, type ModelGroupBy } from "@/lib/browse-group-by"
import {
  fetchInstalledModels,
  formatModelSize,
  uninstallHelperModel,
} from "@/lib/helper"
import { cn } from "@/lib/utils"
import { useBrowseFilterFacets } from "@/stores/browse-filter-facets"

type InstalledCatalogModel = CatalogModel & {
  installedAt: string
}

function modelTone(engine: string): string {
  if (engine === "kokoro") {
    return "from-[oklch(0.58_0.1_250)] via-[oklch(0.4_0.09_255)] to-[oklch(0.24_0.05_260)]"
  }
  return "from-[oklch(0.62_0.08_70)] via-[oklch(0.42_0.07_50)] to-[oklch(0.24_0.04_45)]"
}

function ModelCardView({
  model,
  selected,
  onSelect,
  index,
}: {
  model: InstalledCatalogModel
  selected: boolean
  onSelect: () => void
  index: number
}) {
  return (
    <motion.button
      type="button"
      onClick={onSelect}
      data-testid={`model-card-${model.id}`}
      aria-pressed={selected}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...easeInOutTransition, delay: Math.min(index, 12) * 0.03 }}
      className={cn(
        "relative flex min-h-36 w-full flex-col justify-between overflow-hidden rounded-xl bg-gradient-to-br p-4 text-left",
        "transition-[transform,box-shadow,filter] duration-200",
        "hover:brightness-110",
        "focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none",
        selected
          ? "z-[1] scale-[1.02] shadow-lg ring-2 ring-white ring-offset-2 ring-offset-background"
          : "ring-0",
        modelTone(model.engine)
      )}
    >
      <div className="pointer-events-none absolute inset-0 [background-image:radial-gradient(circle_at_20%_20%,white_0.5px,transparent_0.6px)] [background-size:10px_10px] opacity-30" />
      {selected ? (
        <span className="absolute top-3 right-3 z-[1] rounded-md bg-white px-2 py-0.5 text-sm font-medium text-foreground">
          Selected
        </span>
      ) : null}
      <div className="relative flex flex-col gap-1">
        <span className="font-heading text-xl leading-tight font-medium text-white">
          {model.name}
        </span>
        <span className="text-sm text-white/80">{model.engine}</span>
      </div>
      <div className="relative flex flex-wrap gap-2">
        <span className="rounded-md bg-white/20 px-2.5 py-1 text-sm text-white">
          {formatModelSize(model.sizeBytes)}
        </span>
      </div>
    </motion.button>
  )
}

function ModelInspector({
  model,
  onClose,
  onUninstalled,
}: {
  model: InstalledCatalogModel
  onClose: () => void
  onUninstalled: (modelId: string) => void
}) {
  const { state } = useHelperStatus()
  const [uninstalling, setUninstalling] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function onUninstall() {
    setUninstalling(true)
    setError(null)
    const result = await uninstallHelperModel(model.id)
    setUninstalling(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onUninstalled(model.id)
    onClose()
  }

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="model-inspector">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="font-heading text-base font-medium text-foreground">
          Model detail
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close model inspector"
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4 text-base">
        <div className="flex flex-col gap-2">
          <h3 className="font-heading text-xl font-medium text-foreground">
            {model.name}
          </h3>
          <p className="text-base text-muted-foreground">{model.engine}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <span className="rounded-md bg-muted px-2.5 py-1 text-sm text-foreground/80">
              {formatModelSize(model.sizeBytes)}
            </span>
            <span className="rounded-md bg-muted px-2.5 py-1 text-sm text-foreground/80">
              Installed
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">Details</p>
          <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/30 p-4">
            <p className="text-base text-muted-foreground">
              Size: {formatModelSize(model.sizeBytes)}
            </p>
            <p className="text-base text-muted-foreground">
              {model.hardwareRequirements}
            </p>
            <p className="text-base text-muted-foreground">
              Installed at: {model.installedAt}
            </p>
            {error ? (
              <p className="text-base text-destructive">{error}</p>
            ) : null}
          </div>
        </div>

        <div className="mt-auto flex flex-col gap-2 pt-4">
          <Button
            type="button"
            variant="destructive"
            onClick={() => void onUninstall()}
            disabled={uninstalling || state !== "connected"}
          >
            {uninstalling ? "Uninstalling…" : `Uninstall ${model.name}`}
          </Button>
          {state !== "connected" ? (
            <p className="text-sm text-muted-foreground">
              Connect the local helper to uninstall.
            </p>
          ) : null}
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}

function toggleInSet(set: Set<string>, value: string): Set<string> {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

function matchesFilters(
  model: InstalledCatalogModel,
  search: string,
  engines: Set<string>
): boolean {
  const q = search.trim().toLowerCase()
  if (q && !model.name.toLowerCase().includes(q)) return false
  if (engines.size > 0 && !engines.has(model.engine)) return false
  return true
}

export function BrowseModels({ catalog }: { catalog: CatalogModel[] }) {
  const setAside = useSetInsetAside()
  const setFilterAside = useSetFilterAside()
  const facets = useBrowseFilterFacets()
  const { state } = useHelperStatus()
  const [loadState, setLoadState] = React.useState<
    "loading" | "ready" | "helper_missing"
  >("loading")
  const [installed, setInstalled] = React.useState<InstalledCatalogModel[]>([])
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [filtersOpen, setFiltersOpen] = React.useState(false)
  const [search, setSearch] = React.useState("")
  const [engines, setEngines] = React.useState<Set<string>>(() => new Set())
  const [groupBy, setGroupBy] = React.useState<ModelGroupBy>("none")

  const refreshInstalled = React.useCallback(
    async (signal?: AbortSignal) => {
      if (state === "checking") {
        setLoadState("loading")
        return
      }
      if (state !== "connected") {
        setInstalled([])
        setLoadState("helper_missing")
        return
      }
      setLoadState("loading")
      const rows = await fetchInstalledModels(undefined, signal)
      if (signal?.aborted) return
      if (!rows) {
        setInstalled([])
        setLoadState("helper_missing")
        return
      }
      const byId = new Map(catalog.map((m) => [m.id, m]))
      const next: InstalledCatalogModel[] = []
      for (const row of rows) {
        const meta = byId.get(row.modelId)
        if (!meta) continue
        next.push({ ...meta, installedAt: row.installedAt })
      }
      next.sort((a, b) => a.name.localeCompare(b.name))
      setInstalled(next)
      setLoadState("ready")
    },
    [catalog, state]
  )

  React.useEffect(() => {
    const controller = new AbortController()
    void refreshInstalled(controller.signal)
    return () => controller.abort()
  }, [refreshInstalled])

  const filtered = React.useMemo(
    () =>
      installed.filter((model) => matchesFilters(model, search, engines)),
    [installed, search, engines]
  )

  const groups = React.useMemo(
    () => groupByEngine(filtered, groupBy),
    [filtered, groupBy]
  )
  const groupKeysSignature = `${groupBy}:${groups.map((g) => g.key).join("|")}`
  const groupKeys = React.useMemo(
    () => groups.map((g) => g.key),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by signature
    [groupKeysSignature]
  )
  const [openGroups, setOpenGroups] = React.useState<string[] | undefined>(
    undefined
  )
  React.useEffect(() => {
    setOpenGroups(groupKeys)
  }, [groupKeys])

  const selected = React.useMemo(
    () => filtered.find((m) => m.id === selectedId) ?? null,
    [filtered, selectedId]
  )

  const activeFilterCount = engines.size + (search.trim() ? 1 : 0)

  function clearFilters() {
    setSearch("")
    setEngines(new Set())
  }

  React.useEffect(() => {
    if (selectedId && !filtered.some((m) => m.id === selectedId)) {
      setSelectedId(null)
    }
  }, [filtered, selectedId])

  React.useEffect(() => {
    if (!filtersOpen) {
      setFilterAside(null)
      return
    }
    setFilterAside(
      <BrowseFilterAside
        testId="model-filters"
        activeCount={activeFilterCount}
        onClear={clearFilters}
        onClose={() => setFiltersOpen(false)}
        filterBy={
          <>
            <div className="flex flex-col gap-2">
              <Label
                htmlFor="model-search"
                className="text-sm text-muted-foreground"
              >
                Search
              </Label>
              <Input
                id="model-search"
                data-testid="model-search"
                placeholder="Model name…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-lg text-base"
              />
            </div>
            {facets.engines.length > 0 ? (
              <fieldset className="flex flex-col gap-2.5">
                <legend className="text-sm font-medium text-muted-foreground">
                  Engine
                </legend>
                <div className="flex flex-wrap gap-2">
                  {facets.engines.map((engine) => (
                    <FilterTag
                      key={engine}
                      label={engineLabel(engine)}
                      selected={engines.has(engine)}
                      onToggle={() =>
                        setEngines((prev) => toggleInSet(prev, engine))
                      }
                      testId={`filter-engine-${engine.toLowerCase()}`}
                    />
                  ))}
                </div>
              </fieldset>
            ) : null}
          </>
        }
        groupBy={
          <div className="flex flex-col gap-2">
            <Label htmlFor="model-group-by">Group by</Label>
            <FilterSelect
              id="model-group-by"
              data-testid="model-group-by"
              value={groupBy}
              onValueChange={(next) => setGroupBy(next as ModelGroupBy)}
              options={[
                { value: "none", label: "None" },
                { value: "engine", label: "Engine" },
              ]}
            />
          </div>
        }
        viewAs={<ViewAsListOnly />}
      />
    )
  }, [
    filtersOpen,
    setFilterAside,
    activeFilterCount,
    search,
    engines,
    facets.engines,
    groupBy,
  ])

  React.useEffect(() => {
    if (!selected) {
      setAside(null)
      return
    }

    setAside(
      <ModelInspector
        key={selected.id}
        model={selected}
        onClose={() => setSelectedId(null)}
        onUninstalled={(modelId) => {
          setInstalled((prev) => prev.filter((m) => m.id !== modelId))
        }}
      />
    )
  }, [selected, setAside])

  React.useEffect(() => () => setAside(null), [setAside])
  React.useEffect(() => () => setFilterAside(null), [setFilterAside])

  const countLabel =
    loadState === "loading"
      ? "Loading…"
      : filtered.length === installed.length
        ? `${filtered.length} models`
        : `${filtered.length} of ${installed.length} models`

  function renderModelCard(model: InstalledCatalogModel, index: number) {
    return (
      <ModelCardView
        key={model.id}
        model={model}
        index={index}
        selected={selectedId === model.id}
        onSelect={() => {
          setSelectedId((current) => (current === model.id ? null : model.id))
        }}
      />
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <BrowsePageHeader
        title="Models"
        countLabel={countLabel}
        filterOpen={filtersOpen}
        onFilterClick={() => setFiltersOpen((open) => !open)}
        activeFilterCount={activeFilterCount}
        filterTestId="model-filter-button"
      />
      <div className="min-h-0 min-w-0 flex-1 [scrollbar-gutter:stable] overflow-y-auto pr-3">
        {loadState === "loading" ? (
          <p
            className="py-12 text-center text-base text-muted-foreground"
            data-testid="models-loading"
          >
            Checking installed models…
          </p>
        ) : loadState === "helper_missing" ? (
          <p
            className="py-12 text-center text-base text-muted-foreground"
            data-testid="models-helper-missing"
          >
            Connect the local helper to see installed models.
          </p>
        ) : filtered.length === 0 ? (
          <p
            className="py-12 text-center text-base text-muted-foreground"
            data-testid="models-empty"
          >
            {installed.length === 0
              ? "No models installed yet. Install one from Browse Voices."
              : "No models match these filters."}
          </p>
        ) : groupBy === "none" ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {filtered.map((model, index) => renderModelCard(model, index))}
          </div>
        ) : (
          <Accordion
            multiple
            value={openGroups ?? groupKeys}
            onValueChange={setOpenGroups}
          >
            {groups.map((group) => (
              <AccordionItem key={group.key} value={group.key}>
                <AccordionTrigger>
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-3 pr-2">
                    <span className="truncate">{group.label}</span>
                    <span className="shrink-0 text-sm font-normal text-muted-foreground">
                      {group.items.length}
                    </span>
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                    {group.items.map((model, index) =>
                      renderModelCard(model, index)
                    )}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>
      <span className="sr-only" data-testid="model-count">
        {countLabel}
      </span>
    </div>
  )
}
