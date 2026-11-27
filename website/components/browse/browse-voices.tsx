"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon, PlayIcon } from "@hugeicons/core-free-icons"
import { motion } from "motion/react"

import {
  AddToCollectionButton,
  type CollectionPickerItem,
} from "@/components/collections/add-to-collection-button"
import { BulkAddToCollectionBar } from "@/components/collections/bulk-add-to-collection-bar"
import { useSetInsetAside } from "@/components/inset-aside"
import { VoteButton } from "@/components/votes/vote-button"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useHelperStatus } from "@/hooks/use-helper-status"
import {
  samplePlayerKey,
  useVoiceSamplePlayer,
} from "@/hooks/use-voice-sample-player"
import { easeInOutTransition } from "@/lib/animation"
import {
  readStoredBrowseVoiceFilters,
  writeStoredBrowseVoiceFilters,
} from "@/lib/browse-voice-filters"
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
import type { VoteState } from "@/db/votes"
import type { VoiceCard, VoiceInstallInfo, VoiceSampleKind } from "@/db/voice-types"

const GENDER_TAGS = ["Female", "Male"] as const

function collectLanguages(voices: VoiceCard[]): string[] {
  const set = new Set<string>()
  for (const voice of voices) {
    for (const tag of voice.tags) {
      if (!GENDER_TAGS.includes(tag as (typeof GENDER_TAGS)[number])) {
        set.add(tag)
      }
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b))
}

function voiceMatchesFilters(
  voice: VoiceCard,
  search: string,
  genders: Set<string>,
  languages: Set<string>
): boolean {
  const q = search.trim().toLowerCase()
  if (q && !voice.name.toLowerCase().includes(q)) return false
  if (genders.size > 0 && !voice.tags.some((t) => genders.has(t))) return false
  if (languages.size > 0 && !voice.tags.some((t) => languages.has(t))) {
    return false
  }
  return true
}

function previewTone(voice: VoiceCard): string {
  const female = voice.tags.includes("Female")
  if (female) {
    return "from-[oklch(0.72_0.12_55)] via-[oklch(0.55_0.14_45)] to-[oklch(0.32_0.06_40)]"
  }
  return "from-[oklch(0.62_0.08_70)] via-[oklch(0.42_0.07_50)] to-[oklch(0.24_0.04_45)]"
}

function FilterTag({
  label,
  selected,
  onToggle,
  testId,
}: {
  label: string
  selected: boolean
  onToggle: () => void
  testId: string
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      data-testid={testId}
      aria-pressed={selected}
      className={cn(
        "rounded-md px-3 py-1.5 text-sm transition-colors",
        "ring-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        selected
          ? "bg-primary text-primary-foreground ring-primary"
          : "bg-muted/60 text-foreground/80 ring-transparent hover:bg-muted hover:text-foreground"
      )}
    >
      {label}
    </button>
  )
}

function FilterPanel({
  search,
  onSearch,
  genders,
  onToggleGender,
  languages,
  selectedLanguages,
  onToggleLanguage,
  onClear,
  activeCount,
  voiceCountLabel,
}: {
  search: string
  onSearch: (value: string) => void
  genders: Set<string>
  onToggleGender: (tag: string) => void
  languages: string[]
  selectedLanguages: Set<string>
  onToggleLanguage: (tag: string) => void
  onClear: () => void
  activeCount: number
  voiceCountLabel: string
}) {
  return (
    <aside
      className="flex max-h-full w-72 shrink-0 flex-col self-start overflow-y-auto rounded-xl border border-border bg-card text-card-foreground shadow-sm"
      data-testid="voice-filters"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex min-w-0 flex-1 flex-row items-baseline gap-2">
          <h2 className="font-heading text-base font-medium text-foreground">
            Filters
          </h2>
          <p
            className="text-base text-muted-foreground"
            data-testid="voice-count"
          >
            {voiceCountLabel}
          </p>
        </div>
        {activeCount > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 shrink-0 px-2.5 text-sm"
            onClick={onClear}
            data-testid="clear-filters"
          >
            Clear ({activeCount})
          </Button>
        ) : null}
      </div>
      <div className="flex flex-col gap-6 p-4">
        <div className="flex flex-col gap-2">
          <Label
            htmlFor="voice-search"
            className="text-sm text-muted-foreground"
          >
            Search
          </Label>
          <Input
            id="voice-search"
            data-testid="voice-search"
            placeholder="Voice name…"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            className="rounded-lg text-base"
          />
        </div>

        <fieldset className="flex flex-col gap-2.5">
          <legend className="text-sm font-medium text-muted-foreground">
            Gender
          </legend>
          <div className="flex flex-wrap gap-2">
            {GENDER_TAGS.map((tag) => (
              <FilterTag
                key={tag}
                label={tag}
                selected={genders.has(tag)}
                onToggle={() => onToggleGender(tag)}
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
            {languages.map((tag) => (
              <FilterTag
                key={tag}
                label={tag}
                selected={selectedLanguages.has(tag)}
                onToggle={() => onToggleLanguage(tag)}
                testId={`filter-language-${tag.toLowerCase().replace(/\s+/g, "-")}`}
              />
            ))}
          </div>
        </fieldset>
      </div>
    </aside>
  )
}

function VoiceCardView({
  voice,
  selected,
  onSelect,
  checked,
  onCheckedChange,
  index,
  signedIn,
  collections,
  vote,
  canVote,
  onVisibleSample,
}: {
  voice: VoiceCard
  selected: boolean
  onSelect: () => void
  checked: boolean
  onCheckedChange: (next: boolean) => void
  index: number
  signedIn: boolean
  collections: CollectionPickerItem[]
  vote: VoteState | null
  canVote: boolean
  onVisibleSample?: (voice: VoiceCard, visible: boolean) => void
}) {
  const rootRef = React.useRef<HTMLDivElement>(null)
  const gender = voice.tags.find((t) =>
    GENDER_TAGS.includes(t as (typeof GENDER_TAGS)[number])
  )
  const language = voice.tags.find(
    (t) => !GENDER_TAGS.includes(t as (typeof GENDER_TAGS)[number])
  )

  React.useEffect(() => {
    const node = rootRef.current
    if (!node || !onVisibleSample || !voice.hasProcessedSample) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          onVisibleSample(voice, entry.isIntersecting)
        }
      },
      { root: null, rootMargin: "80px", threshold: 0.15 }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [onVisibleSample, voice])

  return (
    <motion.div
      ref={rootRef}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...easeInOutTransition, delay: Math.min(index, 12) * 0.03 }}
      className="relative"
    >
      <button
        type="button"
        onClick={onSelect}
        data-testid={`voice-card-${voice.engineVoiceId}`}
        aria-pressed={selected}
        className={cn(
          "relative flex min-h-36 w-full flex-col justify-between overflow-hidden rounded-xl bg-gradient-to-br p-4 text-left",
          "transition-[transform,box-shadow,filter] duration-200",
          "hover:brightness-110",
          "focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none",
          selected
            ? "z-[1] scale-[1.02] shadow-lg ring-2 ring-white ring-offset-2 ring-offset-background"
            : checked
              ? "ring-2 ring-white/80 ring-offset-2 ring-offset-background"
              : "ring-0",
          previewTone(voice)
        )}
      >
        <div className="pointer-events-none absolute inset-0 [background-image:radial-gradient(circle_at_20%_20%,white_0.5px,transparent_0.6px)] [background-size:10px_10px] opacity-30" />
        {selected ? (
          <span className="absolute top-3 left-3 z-[1] rounded-md bg-white px-2 py-0.5 text-sm font-medium text-foreground">
            Detail
          </span>
        ) : null}
        <div
          className={cn(
            "relative flex flex-col gap-1 pr-16",
            selected && "pt-7"
          )}
        >
          <span className="font-heading text-xl leading-tight font-medium text-white">
            {voice.name}
          </span>
          <span className="text-sm text-white/80">{voice.modelName}</span>
        </div>
        <div className="relative flex flex-wrap gap-2">
          {gender ? (
            <span className="rounded-md bg-white/20 px-2.5 py-1 text-sm text-white">
              {gender}
            </span>
          ) : null}
          {language ? (
            <span className="rounded-md bg-white/20 px-2.5 py-1 text-sm text-white">
              {language}
            </span>
          ) : null}
        </div>
      </button>
      <div className="absolute top-2 right-2 z-[2] flex gap-1">
        <AddToCollectionButton
          voiceId={voice.id}
          testId={`add-to-collection-${voice.engineVoiceId}`}
          signedIn={signedIn}
          collections={collections}
          stopCardSelect
          className="bg-white/90 text-foreground hover:bg-white"
        />
        <VoteButton
          target="voice"
          targetId={voice.id}
          initial={vote}
          canVote={canVote}
          stopPropagation
          className="bg-white/90 text-foreground hover:bg-white"
        />
      </div>
      {signedIn ? (
        <div
          className="absolute bottom-2 left-2 z-[2]"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <Checkbox
            checked={checked}
            onCheckedChange={(value) => onCheckedChange(value === true)}
            aria-label={`Select ${voice.name} for collection`}
            data-testid={`voice-check-${voice.engineVoiceId}`}
            className="size-5 border-white/80 bg-white/90 data-checked:border-white data-checked:bg-white data-checked:text-foreground"
          />
        </div>
      ) : null}
    </motion.div>
  )
}

function SampleRow({
  label,
  voiceId,
  kind,
  available,
  testId,
  player,
}: {
  label: string
  voiceId: string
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
        onClick={() => void player.toggle(voiceId, kind)}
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
    setInstalling(true)
    setInstallError(null)
    const result = await installHelperModel(voice.modelId)
    setInstalling(false)
    if (!result.ok) {
      setInstallError(result.error)
      return
    }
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
              kind="original"
              available
              testId="sample-original"
              player={player}
            />
          ) : null}
          <SampleRow
            label="Processed sample"
            voiceId={voice.id}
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

function toggleInSet(set: Set<string>, value: string): Set<string> {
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
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [checkedIds, setCheckedIds] = React.useState<Set<string>>(
    () => new Set()
  )
  const [filtersReady, setFiltersReady] = React.useState(false)
  const [search, setSearch] = React.useState("")
  const [genders, setGenders] = React.useState<Set<string>>(() => new Set())
  const [languages, setLanguages] = React.useState<Set<string>>(() => new Set())
  const { state: helperState } = useHelperStatus()
  const helperConnected = helperState === "connected"
  const samplePlayer = useVoiceSamplePlayer(helperConnected)

  React.useEffect(() => {
    const stored = readStoredBrowseVoiceFilters()
    if (stored) {
      setSearch(stored.search)
      setGenders(new Set(stored.genders))
      setLanguages(new Set(stored.languages))
    }
    setFiltersReady(true)
  }, [])

  React.useEffect(() => {
    if (!filtersReady) return
    writeStoredBrowseVoiceFilters({
      search,
      genders: [...genders],
      languages: [...languages],
    })
  }, [filtersReady, search, genders, languages])

  function clearFilters() {
    setSearch("")
    setGenders(new Set())
    setLanguages(new Set())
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

  const languageOptions = React.useMemo(
    () => collectLanguages(voices),
    [voices]
  )

  const filtered = React.useMemo(
    () =>
      voices.filter((voice) =>
        voiceMatchesFilters(voice, search, genders, languages)
      ),
    [voices, search, genders, languages]
  )

  const selected = React.useMemo(
    () => filtered.find((v) => v.id === selectedId) ?? null,
    [filtered, selectedId]
  )
  const activeFilterCount =
    genders.size + languages.size + (search.trim() ? 1 : 0)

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

  const voiceCountLabel =
    filtered.length === voices.length
      ? `${filtered.length} voices`
      : `${filtered.length} of ${voices.length} voices`

  return (
    <div className="flex min-h-0 flex-1 gap-5 overflow-hidden">
      <FilterPanel
        search={search}
        onSearch={setSearch}
        genders={genders}
        onToggleGender={(tag) => setGenders((prev) => toggleInSet(prev, tag))}
        languages={languageOptions}
        selectedLanguages={languages}
        onToggleLanguage={(tag) =>
          setLanguages((prev) => toggleInSet(prev, tag))
        }
        onClear={clearFilters}
        activeCount={activeFilterCount}
        voiceCountLabel={voiceCountLabel}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 min-w-0 flex-1 [scrollbar-gutter:stable] overflow-y-auto pr-3">
          {filtered.length === 0 ? (
            <p className="py-12 text-center text-base text-muted-foreground">
              No voices match these filters.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {filtered.map((voice, index) => (
                <VoiceCardView
                  key={voice.id}
                  voice={voice}
                  index={index}
                  selected={selectedId === voice.id}
                  onSelect={() => {
                    if (selectedId === voice.id) {
                      samplePlayer.stop()
                      setSelectedId(null)
                      return
                    }
                    setSelectedId(voice.id)
                    if (voice.hasProcessedSample) {
                      void samplePlayer.play(voice.id, "processed")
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
              ))}
            </div>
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
    </div>
  )
}
