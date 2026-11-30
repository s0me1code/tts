"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon, PlayIcon } from "@hugeicons/core-free-icons"

import {
  AddToCollectionButton,
  type CollectionPickerItem,
} from "@/components/collections/add-to-collection-button"
import { BulkAddToCollectionBar } from "@/components/collections/bulk-add-to-collection-bar"
import {
  BrowseFilterAside,
} from "@/components/browse/browse-filter-aside"
import { BrowsePageHeader } from "@/components/browse/browse-page-header"
import {
  BrowseVoiceCard,
  DEFAULT_VOICE_VIEW,
  VoiceTableHeader,
  VoiceViewSwitch,
  readStoredVoiceView,
  voiceGridClass,
  writeStoredVoiceView,
  type VoiceViewId,
} from "@/components/browse/browse-voice-card"
import { FilterTag, GroupByTags } from "@/components/browse/filter-tag"
import { useSetFilterAside } from "@/components/filter-aside"
import { useSetInsetAside } from "@/components/inset-aside"
import { useShellActivity } from "@/components/shell-activity/shell-activity"
import { VoteButton } from "@/components/votes/vote-button"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useHelperStatus } from "@/hooks/use-helper-status"
import {
  samplePlayerKey,
  useVoiceSamplePlayer,
} from "@/hooks/use-voice-sample-player"
import { engineLabel } from "@/lib/browse-filter-facets"
import {
  groupVoices,
  type VoiceGroupBy,
} from "@/lib/browse-group-by"
import {
  readStoredBrowseVoiceFilters,
  writeStoredBrowseVoiceFilters,
} from "@/lib/browse-voice-filters"
import {
  DELIVERY_FILTER_OPTIONS,
  DELIVERY_LABELS,
  type VoiceDelivery,
} from "@/lib/voice-affordability"
import {
  fetchInstalledModels,
  formatModelSize,
  installHelperModel,
  installVoiceSample,
} from "@/lib/helper"
import {
  createSamplePrefetchQueue,
  httpPrefetchRunner,
} from "@/lib/sample-prefetch"
import {
  absoluteSiteSampleUrl,
  siteSampleUrl,
} from "@/lib/voice-sample"
import { cn } from "@/lib/utils"
import { useBrowseFilterFacets } from "@/stores/browse-filter-facets"
import type { VoteState } from "@/db/votes"
import type { VoiceCard, VoiceInstallInfo, VoiceSampleKind } from "@/db/voice-types"

function voiceMatchesFilters(
  voice: VoiceCard,
  search: string,
  genders: Set<string>,
  languages: Set<string>,
  deliveries: Set<VoiceDelivery>,
  engines: Set<string>
): boolean {
  const q = search.trim().toLowerCase()
  if (q && !voice.name.toLowerCase().includes(q)) return false
  if (genders.size > 0 && !voice.tags.some((t) => genders.has(t))) return false
  if (languages.size > 0 && !voice.tags.some((t) => languages.has(t))) {
    return false
  }
  if (deliveries.size > 0 && !deliveries.has(voice.delivery)) return false
  if (engines.size > 0 && !engines.has(voice.engine)) return false
  return true
}

function SampleRow({
  label,
  voiceId,
  voiceName,
  kind,
  available,
  testId,
  player,
}: {
  label: string
  voiceId: string
  voiceName: string
  kind: VoiceSampleKind
  available: boolean
  testId: string
  player: ReturnType<typeof useVoiceSamplePlayer>
}) {
  const key = samplePlayerKey(voiceId, kind)
  const playing = player.playing && player.activeKey === key
  const installing = player.installingKey === key

  if (!available) {
    return (
      <button
        type="button"
        disabled
        data-testid={testId}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-border bg-muted/30 px-3 text-left text-base text-muted-foreground disabled:opacity-70"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-background ring-1 ring-border">
          <HugeiconsIcon icon={PlayIcon} strokeWidth={2} className="size-4" />
        </span>
        <span className="flex-1 truncate">{label}</span>
        <span className="text-sm">Unavailable</span>
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => void player.toggle(voiceId, kind, voiceName)}
        disabled={installing}
        data-testid={testId}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-border bg-muted/30 px-3 text-left text-base text-foreground transition-colors hover:bg-muted/50 disabled:opacity-70"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-background ring-1 ring-border">
          <HugeiconsIcon icon={PlayIcon} strokeWidth={2} className="size-4" />
        </span>
        <span className="flex-1 truncate">{label}</span>
        <span className="text-sm text-muted-foreground">
          {installing ? "Installing…" : playing ? "Playing" : "Play"}
        </span>
      </button>
      {player.error && player.activeKey === key ? (
        <p className="text-sm text-destructive" data-testid={`${testId}-error`}>
          {player.error}
        </p>
      ) : null}
    </div>
  )
}

function VoiceInspector({
  voice,
  installInfo,
  onClose,
  signedIn,
  collections,
  vote,
  canVote,
  player,
}: {
  voice: VoiceCard
  installInfo: VoiceInstallInfo | null
  onClose: () => void
  signedIn: boolean
  collections: CollectionPickerItem[]
  vote: VoteState | null
  canVote: boolean
  player: ReturnType<typeof useVoiceSamplePlayer>
}) {
  const { state } = useHelperStatus()
  const shellActivity = useShellActivity()
  const [modelStatus, setModelStatus] = React.useState<
    "loading" | "missing" | "installed"
  >("loading")
  const [installing, setInstalling] = React.useState(false)
  const [installError, setInstallError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let cancelled = false
    const controller = new AbortController()

    async function check() {
      setModelStatus("loading")
      if (state === "checking") return
      if (state !== "connected") {
        if (!cancelled) setModelStatus("missing")
        return
      }
      const installed = await fetchInstalledModels(undefined, controller.signal)
      if (cancelled) return
      if (!installed) {
        setModelStatus("missing")
        return
      }
      setModelStatus(
        installed.some((m) => m.modelId === voice.modelId)
          ? "installed"
          : "missing"
      )
    }
    void check()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [state, voice.modelId])

  async function onInstall() {
    const downloadId = `model:${voice.modelId}`
    setInstalling(true)
    setInstallError(null)
    shellActivity.startDownload(
      downloadId,
      "Model install",
      voice.modelId
    )
    const result = await installHelperModel(
      voice.modelId,
      undefined,
      undefined,
      (progress, detail) => {
        shellActivity.updateDownload(downloadId, {
          progress,
          detail: detail ? `${voice.modelId} · ${detail}` : voice.modelId,
        })
      }
    )
    setInstalling(false)
    if (!result.ok) {
      setInstallError(result.error)
      shellActivity.failDownload(downloadId, result.error)
      return
    }
    shellActivity.finishDownload(downloadId)
    setModelStatus("installed")
  }

  const sizeLabel = installInfo ? formatModelSize(installInfo.sizeBytes) : null
  const checkingModel = modelStatus === "loading"

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="voice-inspector">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="font-heading text-base font-medium text-foreground">
          Voice detail
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close voice inspector"
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4 text-base">
        <div className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex flex-col gap-2">
              <h3 className="font-heading text-xl font-medium text-foreground">
                {voice.name}
              </h3>
              <p className="text-base text-muted-foreground">{voice.modelName}</p>
              {voice.freeTierNote ? (
                <p
                  className="text-sm text-muted-foreground"
                  data-testid="voice-free-tier"
                >
                  {voice.freeTierNote}
                </p>
              ) : null}
              {voice.tryUrl ? (
                <a
                  href={voice.tryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-primary underline-offset-4 hover:underline"
                  data-testid="voice-try-url"
                >
                  Try / docs
                </a>
              ) : null}
            </div>
            <div className="flex shrink-0 gap-1">
              <AddToCollectionButton
                voiceId={voice.id}
                testId={`add-to-collection-inspector-${voice.engineVoiceId}`}
                signedIn={signedIn}
                collections={collections}
              />
              <VoteButton
                target="voice"
                targetId={voice.id}
                initial={vote}
                canVote={canVote}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {voice.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-muted px-2.5 py-1 text-sm text-foreground/80"
              >
                {tag}
              </span>
            ))}
          </div>
          {voice.isCloned || voice.visibility === "private" || voice.isMine ? (
            <div
              className="flex flex-wrap gap-2 pt-1"
              data-testid="voice-clone-meta"
            >
              {voice.isCloned ? (
                <span className="rounded-md bg-muted px-2.5 py-1 text-sm text-foreground/80">
                  Cloned
                </span>
              ) : null}
              <span className="rounded-md bg-muted px-2.5 py-1 text-sm text-foreground/80">
                {voice.visibility === "private" ? "Private" : "Public"}
              </span>
              {voice.isMine ? (
                <span className="rounded-md bg-muted px-2.5 py-1 text-sm text-foreground/80">
                  Yours
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">Model</p>
          <div
            className="flex flex-col gap-2 rounded-xl border border-border bg-muted/30 p-4"
            data-testid="model-install-prompt"
          >
            {installInfo ? (
              <>
                <p className="text-base font-medium text-foreground">
                  {installInfo.modelName}
                </p>
                <p className="text-base text-muted-foreground">
                  Size: {sizeLabel}
                </p>
                <p className="text-base text-muted-foreground">
                  {installInfo.hardwareRequirements}
                </p>
                {checkingModel ? (
                  <p
                    className="text-base text-muted-foreground"
                    data-testid="model-status-loading"
                  >
                    Checking whether this model is installed…
                  </p>
                ) : voice.delivery === "cloud" ? (
                  <p
                    className="text-base text-muted-foreground"
                    data-testid="model-cloud-byo"
                  >
                    {modelStatus === "installed"
                      ? "Cloud credentials configured on this helper."
                      : "Cloud pack — add BYO API keys on Local → Models (helper). Browse samples work without keys."}
                  </p>
                ) : modelStatus === "installed" ? (
                  <p
                    className="text-base text-muted-foreground"
                    data-testid="model-ready"
                  >
                    Installed on this machine.
                  </p>
                ) : state !== "connected" ? (
                  <p className="text-base text-muted-foreground">
                    Connect the local helper to install this model.
                  </p>
                ) : (
                  <p className="text-base text-muted-foreground">
                    Not installed on this machine.
                  </p>
                )}
                {installError ? (
                  <p className="text-base text-destructive">{installError}</p>
                ) : null}
              </>
            ) : (
              <p className="text-base text-muted-foreground">
                Model details unavailable.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2" data-testid="voice-samples">
          <p className="text-sm font-medium text-muted-foreground">Samples</p>
          {voice.hasOriginalSample ? (
            <SampleRow
              label="Original sample"
              voiceId={voice.id}
              voiceName={voice.name}
              kind="original"
              available
              testId="sample-original"
              player={player}
            />
          ) : null}
          <SampleRow
            label="Processed sample"
            voiceId={voice.id}
            voiceName={voice.name}
            kind="processed"
            available={voice.hasProcessedSample}
            testId="sample-processed"
            player={player}
          />
        </div>

        <div className="mt-auto flex flex-col gap-2 pt-4">
          {checkingModel ? (
            <Button type="button" disabled data-testid="model-action-loading">
              Checking model…
            </Button>
          ) : voice.delivery === "cloud" ? (
            <Button type="button" disabled data-testid="model-cloud-action">
              {modelStatus === "installed"
                ? "Cloud ready (BYO keys)"
                : "Configure keys on Local → Models"}
            </Button>
          ) : modelStatus === "missing" ? (
            <Button
              type="button"
              onClick={() => void onInstall()}
              disabled={installing || state !== "connected" || !installInfo}
            >
              {installing
                ? "Installing…"
                : `Install ${installInfo?.modelName ?? "model"}`}
            </Button>
          ) : (
            <Button type="button" disabled title="Queue / process flow comes next">
              Use voice
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}

function toggleInSet<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

export function BrowseVoices({
  voices,
  installByVoiceId,
  signedIn,
  collections,
  membershipByVoiceId,
  votesByVoiceId,
  canVote,
}: {
  voices: VoiceCard[]
  installByVoiceId: Record<string, VoiceInstallInfo>
  signedIn: boolean
  collections: Array<{ id: string; name: string; isFavorites: boolean }>
  membershipByVoiceId: Record<string, string[]>
  votesByVoiceId: Record<string, VoteState>
  canVote: boolean
}) {
  const setAside = useSetInsetAside()
  const setFilterAside = useSetFilterAside()
  const facets = useBrowseFilterFacets()
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [filtersOpen, setFiltersOpen] = React.useState(false)
  const [checkedIds, setCheckedIds] = React.useState<Set<string>>(
    () => new Set()
  )
  const [filtersReady, setFiltersReady] = React.useState(false)
  const [search, setSearch] = React.useState("")
  const [genders, setGenders] = React.useState<Set<string>>(() => new Set())
  const [languages, setLanguages] = React.useState<Set<string>>(() => new Set())
  const [deliveries, setDeliveries] = React.useState<Set<VoiceDelivery>>(
    () => new Set()
  )
  const [engines, setEngines] = React.useState<Set<string>>(() => new Set())
  const [groupBy, setGroupBy] = React.useState<VoiceGroupBy>("none")
  const [view, setView] = React.useState<VoiceViewId>(DEFAULT_VOICE_VIEW)
  const { state: helperState } = useHelperStatus()
  const helperConnected = helperState === "connected"
  const samplePlayer = useVoiceSamplePlayer(helperConnected)

  React.useEffect(() => {
    const stored = readStoredBrowseVoiceFilters()
    if (stored) {
      setSearch(stored.search)
      setGenders(new Set(stored.genders))
      setLanguages(new Set(stored.languages))
      setDeliveries(new Set(stored.deliveries))
      setEngines(new Set(stored.engines))
    }
    const storedView = readStoredVoiceView()
    if (storedView) setView(storedView)
    setFiltersReady(true)
  }, [])

  React.useEffect(() => {
    if (!filtersReady) return
    writeStoredBrowseVoiceFilters({
      search,
      genders: [...genders],
      languages: [...languages],
      deliveries: [...deliveries],
      engines: [...engines],
    })
  }, [filtersReady, search, genders, languages, deliveries, engines])

  function onViewChange(next: VoiceViewId) {
    setView(next)
    writeStoredVoiceView(next)
  }

  function clearFilters() {
    setSearch("")
    setGenders(new Set())
    setLanguages(new Set())
    setDeliveries(new Set())
    setEngines(new Set())
  }

  const prefetchRef = React.useRef(
    createSamplePrefetchQueue(3, httpPrefetchRunner())
  )

  React.useEffect(() => {
    prefetchRef.current.clear()
    if (helperConnected) {
      prefetchRef.current = createSamplePrefetchQueue(3, async (key) => {
        const [voiceId, kind] = key.split(":")
        if (!voiceId || (kind !== "processed" && kind !== "original")) return
        await installVoiceSample(
          voiceId,
          kind,
          absoluteSiteSampleUrl(voiceId, kind)
        )
      })
    } else {
      prefetchRef.current = createSamplePrefetchQueue(3, httpPrefetchRunner())
    }
  }, [helperConnected])

  const onVisibleSample = React.useCallback(
    (voice: VoiceCard, visible: boolean) => {
      if (!voice.hasProcessedSample) return
      const key = helperConnected
        ? `${voice.id}:processed`
        : siteSampleUrl(voice.id, "processed")
      if (visible) prefetchRef.current.enqueue(key)
      else prefetchRef.current.cancel(key)
    },
    [helperConnected]
  )

  React.useEffect(() => {
    if (!selectedId) return
    const selectedVoice = voices.find((v) => v.id === selectedId)
    if (!selectedVoice?.hasProcessedSample) return
    const key = helperConnected
      ? `${selectedVoice.id}:processed`
      : siteSampleUrl(selectedVoice.id, "processed")
    prefetchRef.current.enqueue(key)
  }, [selectedId, voices, helperConnected])

  const filtered = React.useMemo(
    () =>
      voices.filter((voice) =>
        voiceMatchesFilters(
          voice,
          search,
          genders,
          languages,
          deliveries,
          engines
        )
      ),
    [voices, search, genders, languages, deliveries, engines]
  )

  const groups = React.useMemo(
    () => groupVoices(filtered, groupBy),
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
    () => filtered.find((v) => v.id === selectedId) ?? null,
    [filtered, selectedId]
  )
  const activeFilterCount =
    genders.size +
    languages.size +
    deliveries.size +
    engines.size +
    (search.trim() ? 1 : 0)

  function pickerFor(voiceId: string): CollectionPickerItem[] {
    const membership = new Set(membershipByVoiceId[voiceId] ?? [])
    return collections.map((item) => ({
      ...item,
      hasVoice: membership.has(item.id),
    }))
  }

  React.useEffect(() => {
    if (selectedId && !filtered.some((v) => v.id === selectedId)) {
      setSelectedId(null)
    }
  }, [filtered, selectedId])

  React.useEffect(() => {
    setCheckedIds((prev) => {
      if (prev.size === 0) return prev
      const visible = new Set(filtered.map((voice) => voice.id))
      let changed = false
      const next = new Set<string>()
      for (const id of prev) {
        if (visible.has(id)) next.add(id)
        else changed = true
      }
      return changed ? next : prev
    })
  }, [filtered])

  const checkedVoiceIds = React.useMemo(() => [...checkedIds], [checkedIds])

  React.useEffect(() => {
    if (!filtersOpen) {
      setFilterAside(null)
      return
    }
    setFilterAside(
      <BrowseFilterAside
        testId="voice-filters"
        activeCount={activeFilterCount}
        onClear={clearFilters}
        viewAs={<VoiceViewSwitch view={view} onChange={onViewChange} />}
        search={
          <Input
            id="voice-search"
            data-testid="voice-search"
            placeholder="Voice name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search voices"
            className="rounded-lg text-base"
          />
        }
        filterBy={
          <>
            <fieldset className="flex flex-col gap-2.5">
              <legend className="text-sm font-medium text-muted-foreground">
                Gender
              </legend>
              <div className="flex flex-wrap gap-2">
                {facets.genders.map((tag) => (
                  <FilterTag
                    key={tag}
                    label={tag}
                    selected={genders.has(tag)}
                    onToggle={() =>
                      setGenders((prev) => toggleInSet(prev, tag))
                    }
                    testId={`filter-gender-${tag.toLowerCase()}`}
                  />
                ))}
              </div>
            </fieldset>
            <fieldset className="flex flex-col gap-2.5">
              <legend className="text-sm font-medium text-muted-foreground">
                Language
              </legend>
              <div className="flex flex-wrap gap-2">
                {facets.languages.map((tag) => (
                  <FilterTag
                    key={tag}
                    label={tag}
                    selected={languages.has(tag)}
                    onToggle={() =>
                      setLanguages((prev) => toggleInSet(prev, tag))
                    }
                    testId={`filter-language-${tag.toLowerCase().replace(/\s+/g, "-")}`}
                  />
                ))}
              </div>
            </fieldset>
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
                    testId={`filter-engine-${engine}`}
                  />
                ))}
              </div>
            </fieldset>
            <fieldset className="flex flex-col gap-2.5">
              <legend className="text-sm font-medium text-muted-foreground">
                Delivery
              </legend>
              <div className="flex flex-wrap gap-2">
                {DELIVERY_FILTER_OPTIONS.map((tag) => (
                  <FilterTag
                    key={tag}
                    label={DELIVERY_LABELS[tag]}
                    selected={deliveries.has(tag)}
                    onToggle={() =>
                      setDeliveries((prev) => toggleInSet(prev, tag))
                    }
                    testId={`filter-delivery-${tag}`}
                  />
                ))}
              </div>
            </fieldset>
          </>
        }
        groupBy={
          <GroupByTags
            testId="voice-group-by"
            value={groupBy}
            onChange={(next) => setGroupBy(next as VoiceGroupBy)}
            options={[
              { value: "none", label: "None" },
              { value: "gender", label: "Gender" },
              { value: "language", label: "Language" },
              { value: "engine", label: "Engine" },
              { value: "delivery", label: "Delivery" },
            ]}
          />
        }
      />
    )
  }, [
    filtersOpen,
    setFilterAside,
    activeFilterCount,
    search,
    genders,
    languages,
    engines,
    deliveries,
    facets.genders,
    facets.languages,
    facets.engines,
    groupBy,
    view,
  ])

  React.useEffect(() => {
    if (!selected) {
      setAside(null)
      return
    }

    setAside(
      <VoiceInspector
        key={selected.id}
        voice={selected}
        installInfo={installByVoiceId[selected.id] ?? null}
        onClose={() => setSelectedId(null)}
        signedIn={signedIn}
        collections={pickerFor(selected.id)}
        vote={votesByVoiceId[selected.id] ?? null}
        canVote={canVote}
        player={samplePlayer}
      />
    )
  }, [
    selected,
    installByVoiceId,
    setAside,
    signedIn,
    collections,
    membershipByVoiceId,
    votesByVoiceId,
    canVote,
    samplePlayer,
  ])

  React.useEffect(() => () => setAside(null), [setAside])
  React.useEffect(() => () => setFilterAside(null), [setFilterAside])

  const voiceCountLabel =
    filtered.length === voices.length
      ? `${filtered.length} voices`
      : `${filtered.length} of ${voices.length} voices`

  function renderVoiceCard(voice: VoiceCard, index: number) {
    return (
      <BrowseVoiceCard
        key={voice.id}
        voice={voice}
        view={view}
        index={index}
        selected={selectedId === voice.id}
        playing={
          samplePlayer.playing &&
          (samplePlayer.activeKey ===
            samplePlayerKey(voice.id, "processed") ||
            samplePlayer.activeKey === samplePlayerKey(voice.id, "original"))
        }
        onSelect={() => {
          if (selectedId === voice.id) {
            samplePlayer.stop()
            setSelectedId(null)
            return
          }
          setSelectedId(voice.id)
          if (voice.hasProcessedSample) {
            void samplePlayer.play(voice.id, "processed", voice.name)
          }
        }}
        checked={checkedIds.has(voice.id)}
        onCheckedChange={(next) => {
          setCheckedIds((prev) => {
            const copy = new Set(prev)
            if (next) copy.add(voice.id)
            else copy.delete(voice.id)
            return copy
          })
        }}
        signedIn={signedIn}
        collections={pickerFor(voice.id)}
        vote={votesByVoiceId[voice.id] ?? null}
        canVote={canVote}
        onVisibleSample={onVisibleSample}
      />
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <BrowsePageHeader
        title="Voices"
        countLabel={voiceCountLabel}
        filterOpen={filtersOpen}
        onFilterClick={() => setFiltersOpen((open) => !open)}
        activeFilterCount={activeFilterCount}
        filterTestId="voice-filter-button"
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 min-w-0 flex-1 [scrollbar-gutter:stable] overflow-y-auto pr-3">
          {filtered.length === 0 ? (
            <p className="py-12 text-center text-base text-muted-foreground">
              No voices match these filters.
            </p>
          ) : groupBy === "none" ? (
            <div
              className={cn("grid", voiceGridClass(view))}
              data-testid="voice-grid"
            >
              {view === "table" ? (
                <VoiceTableHeader
                  hasCheck={signedIn}
                  hasActionsColumn={
                    canVote || !signedIn || collections.length > 0
                  }
                />
              ) : null}
              {filtered.map((voice, index) => renderVoiceCard(voice, index))}
            </div>
          ) : (
            <Accordion
              multiple
              value={openGroups ?? groupKeys}
              onValueChange={setOpenGroups}
              data-testid="voice-grid"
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
                    <div className={cn("grid", voiceGridClass(view))}>
                      {view === "table" ? (
                        <VoiceTableHeader
                          hasCheck={signedIn}
                          hasActionsColumn={
                            canVote || !signedIn || collections.length > 0
                          }
                        />
                      ) : null}
                      {group.items.map((voice, index) =>
                        renderVoiceCard(voice, index)
                      )}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
        </div>
        {signedIn ? (
          <BulkAddToCollectionBar
            voiceIds={checkedVoiceIds}
            filteredCount={filtered.length}
            allFilteredSelected={
              filtered.length > 0 &&
              filtered.every((voice) => checkedIds.has(voice.id))
            }
            collections={collections}
            onSelectAll={() =>
              setCheckedIds(new Set(filtered.map((voice) => voice.id)))
            }
            onClear={() => setCheckedIds(new Set())}
          />
        ) : null}
      </div>
      <span className="sr-only" data-testid="voice-count">
        {voiceCountLabel}
      </span>
    </div>
  )
}
