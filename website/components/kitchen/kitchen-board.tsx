"use client"

import * as React from "react"
import { flushSync } from "react-dom"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  AiAudioIcon,
  Cancel01Icon,
  InformationCircleIcon,
  LinkSquare01Icon,
  PauseIcon,
  PlayIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons"

import { SourceEditorAside } from "@/components/browse/source-editor-aside"
import { useSetInsetAside } from "@/components/inset-aside"
import { useShellActivity } from "@/components/shell-activity/shell-activity"
import { KitchenAddChooserAside } from "@/components/kitchen/kitchen-add-chooser-aside"
import { KitchenMiniPlayer } from "@/components/kitchen/kitchen-mini-player"
import { SavedPickAside } from "@/components/kitchen/saved-pick-aside"
import { NewPlaylistAside } from "@/components/processed/new-playlist-aside"
import { useProcessedPlayer } from "@/components/processed/pinned-player"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useHelperStatus } from "@/hooks/use-helper-status"
import {
  samplePlayerKey,
  useVoiceSamplePlayer,
} from "@/hooks/use-voice-sample-player"
import type { VoiceCard, VoiceSampleKind } from "@/db/voice-types"
import {
  QWEN_ALIGNER_MODEL,
  QWEN_ALIGNER_MODEL_ID,
  QWEN_TTS_MODEL_ID,
} from "@/db/qwen-voices"
import {
  createHelperJob,
  fetchHardware,
  fetchInstalledModels,
  fetchJobs,
  fetchPlaylists,
  fetchProcessed,
  formatModelSize,
  helperFetchChapter,
  helperProcessedAudioUrl,
  helperTranslate,
  installCloneRefOnHelper,
  installHelperModel,
  pauseHelperJobs,
  removeHelperJob,
  resumeHelperJobs,
  retryHelperJob,
  stopHelperJob,
  type HardwareSnapshot,
  type HelperJob,
  type HelperPlaylist,
  type HelperProcessedItem,
} from "@/lib/helper"
import { siteSampleUrl } from "@/lib/voice-sample"
import {
  groupJobsByVoiceId,
  voiceForChapterIndex,
} from "@/lib/kitchen-distribute"
import {
  loadKitchenSession,
  saveKitchenSession,
  type KitchenSourceMode,
} from "@/lib/kitchen-session"
import {
  GOOGLE_TRANSLATE_LANGUAGE_OPTIONS,
  PASTE_LANGUAGE_OPTIONS,
  keepOrDefaultSecondaryLanguageCode,
  voiceMatchesSourceLanguage,
} from "@/lib/kitchen-voice-language"
import { processedItemTitle } from "@/lib/processed-title"
import {
  bumpSavedPickChapter,
  defaultLanguageCode,
  defaultOtherLanguage,
  languageLabel,
  languageOriginForCode,
  listSavedPicksWithSites,
  listSources,
  loadSavedPicks,
  loadUserSources,
  saveSavedPicks,
  saveUserSources,
  selectableLanguages,
  sourceSupportsLanguagePicker,
  type ContentSource,
  type SavedPick,
  type SourceLanguage,
} from "@/lib/sources"
import { cn } from "@/lib/utils"

const NONE_PLAYLIST = "__none__"
const NEW_PLAYLIST = "__new__"
const ALL_VOICES = "__all__"
const GENDER_TAGS = ["Female", "Male"] as const

type KitchenCollection = {
  id: string
  name: string
  isFavorites: boolean
}

function voiceGender(voice: VoiceCard): string | null {
  return (
    voice.tags.find((t) =>
      GENDER_TAGS.includes(t as (typeof GENDER_TAGS)[number])
    ) ?? null
  )
}

function voiceLanguage(voice: VoiceCard): string | null {
  return (
    voice.tags.find(
      (t) => !GENDER_TAGS.includes(t as (typeof GENDER_TAGS)[number])
    ) ?? null
  )
}

function sampleKindFor(voice: VoiceCard): VoiceSampleKind | null {
  if (voice.hasProcessedSample) return "processed"
  if (voice.hasOriginalSample) return "original"
  return null
}

type AsideTarget = "primary" | "secondary"

type AsideMode =
  | { kind: "chooser"; target: AsideTarget }
  | { kind: "pick"; sourceId: string; target: AsideTarget; languageCode?: string }
  | { kind: "new-source" }
  | { kind: "edit-source"; sourceId: string }
  | { kind: "new-playlist" }
  | null

type DualSkipPrompt = {
  chapter: number
  message: string
  /** Remaining chapters to process after continue (inclusive from). */
  resumeFrom: number
  to: number
}

type ChapterDupPrompt = {
  chapter: number
  existingIds: string[]
  mode: "single" | "dual"
  from: number
  to: number
  chapterIndex: number
}

function queueJobsForChapter(
  jobs: HelperJob[],
  savedPickId: string,
  chapter: number
): HelperJob[] {
  return jobs.filter(
    (j) =>
      j.savedPickId === savedPickId &&
      j.chapter === chapter &&
      j.status !== "succeeded"
  )
}

function isLocalPendingJob(job: HelperJob): boolean {
  return job.id.startsWith("pending-")
}

function dualPendingId(
  side: "l1" | "l2",
  chapter: number | "paste"
): string {
  return `pending-${side}-ch-${chapter}`
}

function makePendingJob(input: {
  id: string
  chapter: number | null
  voiceId: string
  savedPickId: string | null
  sourceId: string | null
  phase: string
}): HelperJob {
  return {
    id: input.id,
    text: "",
    voiceId: input.voiceId,
    engineVoiceId: "",
    modelId: "",
    sourceId: input.sourceId,
    savedPickId: input.savedPickId,
    chapter: input.chapter,
    playlistId: null,
    status: "waiting",
    createdAt: new Date().toISOString(),
    startedAt: null,
    finishedAt: null,
    audioPath: null,
    error: null,
    computeBackend: null,
    deviceName: null,
    wordCount: 0,
    durationSeconds: null,
    phase: input.phase,
    progress: 0,
  }
}

/** Drop local pending once a real job for the same voice+chapter+pick exists. */
function mergeJobsPreservingPending(
  prev: HelperJob[],
  server: HelperJob[]
): HelperJob[] {
  const pending = prev.filter((j) => {
    if (!isLocalPendingJob(j)) return false
    return !server.some(
      (s) =>
        s.voiceId === j.voiceId &&
        s.chapter === j.chapter &&
        s.savedPickId === j.savedPickId
    )
  })
  return [...pending, ...server]
}

function removePendingIds(
  prev: HelperJob[],
  ids: string[]
): HelperJob[] {
  const drop = new Set(ids)
  return prev.filter((j) => !drop.has(j.id))
}

function upsertPendingJobs(
  prev: HelperJob[],
  placeholders: HelperJob[]
): HelperJob[] {
  const ids = new Set(placeholders.map((p) => p.id))
  return [...placeholders, ...prev.filter((j) => !ids.has(j.id))]
}

function setPendingPhase(
  prev: HelperJob[],
  id: string,
  phase: string,
  progress?: number
): HelperJob[] {
  return prev.map((j) =>
    j.id === id
      ? {
          ...j,
          phase,
          progress:
            progress !== undefined
              ? Math.max(0, Math.min(1, progress))
              : j.progress,
        }
      : j
  )
}

/** Same blank-line split as the helper translator. */
function splitParagraphs(text: string): string[] {
  const parts = text
    .replaceAll("\r\n", "\n")
    .split(/\n\n+/)
    .map((part) => part.trim())
    .filter(Boolean)
  return parts.length > 0 ? parts : text.trim() ? [text.trim()] : []
}

/**
 * Translate paragraph-by-paragraph so the L2 queue can show 0–1 progress
 * (same fill UX as synthesizing). One helper call would finish with no ticks.
 */
async function translateWithProgress(
  text: string,
  languageCode: string,
  onProgress: (progress: number) => void
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const paragraphs = splitParagraphs(text)
  if (paragraphs.length === 0) {
    return { ok: false, error: "nothing to translate" }
  }
  onProgress(0)
  const out: string[] = []
  for (let index = 0; index < paragraphs.length; index++) {
    const result = await helperTranslate({
      text: paragraphs[index]!,
      languageCode,
    })
    if (!result.ok) return result
    out.push(result.text)
    onProgress((index + 1) / paragraphs.length)
  }
  return { ok: true, text: out.join("\n\n") }
}

/**
 * True when this language should scrape+translate:
 * Google Translate toggle on, or source `#langselector` origin.
 */
function isTranslateLanguage(
  source: ContentSource | null | undefined,
  languageCode: string | null | undefined,
  forceGoogleTranslate?: boolean
): boolean {
  const code = languageCode?.trim()
  if (!code) return false
  if (forceGoogleTranslate) return true
  return languageOriginForCode(source, code) === "langselector"
}

/** languageCode for /content/chapter when this side needs scrape+translate. */
function chapterTranslateCode(options: {
  source: ContentSource | null | undefined
  languageCode: string | null | undefined
  forceGoogleTranslate?: boolean
}): string | undefined {
  const code = options.languageCode?.trim()
  if (!code) return undefined
  if (
    isTranslateLanguage(
      options.source,
      code,
      options.forceGoogleTranslate
    )
  ) {
    return code
  }
  return undefined
}

function SectionHeading({
  children,
  href,
  onClick,
  testId,
}: {
  children: React.ReactNode
  href?: string
  onClick?: () => void
  testId: string
}) {
  const className =
    "inline-flex items-center gap-1 font-heading text-sm font-medium text-foreground underline-offset-4 hover:underline"

  const label = (
    <>
      <span>{children}</span>
      <HugeiconsIcon
        icon={LinkSquare01Icon}
        strokeWidth={2}
        className="size-3.5 text-muted-foreground"
        aria-hidden
      />
    </>
  )

  if (href) {
    return (
      <Link href={href} className={className} data-testid={testId}>
        {label}
      </Link>
    )
  }

  return (
    <button
      type="button"
      className={cn(className, "text-left")}
      data-testid={testId}
      onClick={onClick}
    >
      {label}
    </button>
  )
}

export function KitchenBoard({
  voices,
  collections,
  membershipByVoiceId,
}: {
  voices: VoiceCard[]
  collections: KitchenCollection[]
  membershipByVoiceId: Record<string, string[]>
}) {
  const { state } = useHelperStatus()
  const shellActivity = useShellActivity()
  const samplePlayer = useVoiceSamplePlayer(state === "connected")
  const setAside = useSetInsetAside()
  const { openItem, releaseAside, restoreAside } = useProcessedPlayer()
  const [installedModelIds, setInstalledModelIds] = React.useState<Set<string>>(
    () => new Set()
  )
  const [modelsLoading, setModelsLoading] = React.useState(true)
  const [selectedVoiceIds, setSelectedVoiceIds] = React.useState<string[]>([])
  const [secondaryVoiceId, setSecondaryVoiceId] = React.useState<string | null>(
    null
  )
  const [selectedCollectionId, setSelectedCollectionId] = React.useState<
    string | null
  >(null)
  const [secondaryCollectionId, setSecondaryCollectionId] = React.useState<
    string | null
  >(null)
  const [sourceMode, setSourceMode] = React.useState<KitchenSourceMode>("paste")
  const [text, setText] = React.useState("")
  const [dualLanguage, setDualLanguage] = React.useState(false)
  const [mixVoices, setMixVoices] = React.useState(false)
  const [secondarySourceMode, setSecondarySourceMode] =
    React.useState<KitchenSourceMode>("source")
  const [secondaryText, setSecondaryText] = React.useState("")
  const [primaryLanguageCode, setPrimaryLanguageCode] = React.useState<
    string | null
  >(null)
  const [secondaryLanguageCode, setSecondaryLanguageCode] = React.useState<
    string | null
  >(null)
  /** Dual L2 via helper Google Translate (default on). */
  const [useGoogleTranslate, setUseGoogleTranslate] = React.useState(true)
  /** Qwen word-level timeline via ForcedAligner (default on). */
  const [wordTimestamps, setWordTimestamps] = React.useState(true)
  const [dualSkipPrompt, setDualSkipPrompt] =
    React.useState<DualSkipPrompt | null>(null)
  const [chapterDupPrompt, setChapterDupPrompt] =
    React.useState<ChapterDupPrompt | null>(null)
  const [userSources, setUserSources] = React.useState<ContentSource[]>([])
  const [savedPicks, setSavedPicks] = React.useState<SavedPick[]>([])
  const [playlists, setPlaylists] = React.useState<HelperPlaylist[]>([])
  const [hydrated, setHydrated] = React.useState(false)
  /** Skip the first post-hydrate save so defaults never overwrite localStorage. */
  const skipNextPersistRef = React.useRef(true)
  /** After hydrate, skip one auto chapter reset for this pick id. */
  const resumeChapterPickIdRef = React.useRef<string | null>(null)
  const [selectedPickId, setSelectedPickId] = React.useState<string | null>(
    null
  )
  const [selectedPlaylistId, setSelectedPlaylistId] = React.useState<
    string | null
  >(null)
  const [fromOpen, setFromOpen] = React.useState(false)
  const [fromFilter, setFromFilter] = React.useState("")
  const [chapterFrom, setChapterFrom] = React.useState(1)
  const [chapterTo, setChapterTo] = React.useState(1)
  const [asideMode, setAsideMode] = React.useState<AsideMode>(null)
  const [submitError, setSubmitError] = React.useState<string | null>(null)
  const [jobs, setJobs] = React.useState<HelperJob[]>([])
  const jobsRef = React.useRef(jobs)
  jobsRef.current = jobs
  const [queuePaused, setQueuePaused] = React.useState(false)
  const [processed, setProcessed] = React.useState<HelperProcessedItem[]>([])
  const [playingId, setPlayingId] = React.useState<string | null>(null)
  const [hardware, setHardware] = React.useState<HardwareSnapshot | null>(null)
  const [installing, setInstalling] = React.useState(false)
  const [batching, setBatching] = React.useState(false)
  const [fetchPreview, setFetchPreview] = React.useState<{
    chapter: number
    title: string
    text: string
  } | null>(null)
  const [translatePreview, setTranslatePreview] = React.useState<{
    chapter: number
    languageCode: string
    text: string
  } | null>(null)
  const [previewing, setPreviewing] = React.useState(false)

  const selectedVoices = React.useMemo(
    () =>
      selectedVoiceIds
        .map((id) => voices.find((v) => v.id === id))
        .filter((v): v is VoiceCard => v != null),
    [selectedVoiceIds, voices]
  )
  const primaryVoice = selectedVoices[0] ?? null
  const secondaryVoice =
    voices.find((v) => v.id === secondaryVoiceId) ?? null
  const modelsNeeded = React.useMemo(() => {
    const list = dualLanguage
      ? [primaryVoice, secondaryVoice].filter((v): v is VoiceCard => v != null)
      : selectedVoices
    return list.filter((v) => !installedModelIds.has(v.modelId))
  }, [
    dualLanguage,
    primaryVoice,
    secondaryVoice,
    selectedVoices,
    installedModelIds,
  ])
  const usesQwenVoice = React.useMemo(() => {
    const list = dualLanguage
      ? [primaryVoice, secondaryVoice].filter((v): v is VoiceCard => v != null)
      : selectedVoices
    return list.some((v) => v.modelId === QWEN_TTS_MODEL_ID)
  }, [dualLanguage, primaryVoice, secondaryVoice, selectedVoices])
  const alignerNeeded =
    wordTimestamps &&
    usesQwenVoice &&
    !installedModelIds.has(QWEN_ALIGNER_MODEL_ID)

  const sources = React.useMemo(() => listSources(userSources), [userSources])
  const sourceNameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const source of sources) map.set(source.id, source.name)
    return map
  }, [sources])
  const picksWithSites = React.useMemo(
    () => listSavedPicksWithSites(savedPicks, sources),
    [savedPicks, sources]
  )
  const selectedPick =
    picksWithSites.find((p) => p.id === selectedPickId) ?? null
  const selectedPickSite = selectedPick
    ? (sources.find((s) => s.id === selectedPick.sourceId) ?? null)
    : null

  const filteredPicks = React.useMemo(() => {
    const base = dualLanguage
      ? picksWithSites.filter((p) => {
        const site = sources.find((s) => s.id === p.sourceId)
        return site != null && sourceSupportsLanguagePicker(site)
      })
      : picksWithSites
    const q = fromFilter.trim().toLowerCase()
    if (!q) return base
    return base.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.siteName.toLowerCase().includes(q) ||
        p.novelKey.toLowerCase().includes(q)
    )
  }, [fromFilter, picksWithSites, dualLanguage, sources])

  const dualUnavailableReason = React.useMemo((): string | null => {
    if (sourceMode === "paste") return null
    if (!selectedPick) {
      return "Choose a Saved pick first, or switch to Paste."
    }
    if (
      !selectedPickSite ||
      !sourceSupportsLanguagePicker(selectedPickSite)
    ) {
      return `${selectedPick.siteName} only has one language. Dual language needs a multi-language source (for example Novel Phoenix) or Paste.`
    }
    return null
  }, [sourceMode, selectedPick, selectedPickSite])

  const primaryLangOptions: SourceLanguage[] = React.useMemo(() => {
    if (sourceMode === "paste" || !selectedPickSite) {
      return PASTE_LANGUAGE_OPTIONS
    }
    const langs = selectableLanguages(selectedPickSite)
    return langs.length > 0 ? langs : PASTE_LANGUAGE_OPTIONS
  }, [sourceMode, selectedPickSite])

  const secondaryLangOptions: SourceLanguage[] = React.useMemo(() => {
    if (useGoogleTranslate) {
      return GOOGLE_TRANSLATE_LANGUAGE_OPTIONS
    }
    if (secondarySourceMode === "paste" || !selectedPickSite) {
      return PASTE_LANGUAGE_OPTIONS
    }
    const langs = selectableLanguages(selectedPickSite)
    return langs.length > 0 ? langs : PASTE_LANGUAGE_OPTIONS
  }, [useGoogleTranslate, secondarySourceMode, selectedPickSite])

  const dualAvailable = dualUnavailableReason == null

  const installedVoices = React.useMemo(() => {
    if (modelsLoading || state !== "connected") return []
    return voices.filter((v) => installedModelIds.has(v.modelId))
  }, [voices, installedModelIds, modelsLoading, state])

  const primaryCollectionVoices = React.useMemo(() => {
    if (!selectedCollectionId) return installedVoices
    return installedVoices.filter((v) =>
      (membershipByVoiceId[v.id] ?? []).includes(selectedCollectionId)
    )
  }, [installedVoices, membershipByVoiceId, selectedCollectionId])

  const secondaryCollectionVoices = React.useMemo(() => {
    if (!secondaryCollectionId) return installedVoices
    return installedVoices.filter((v) =>
      (membershipByVoiceId[v.id] ?? []).includes(secondaryCollectionId)
    )
  }, [installedVoices, membershipByVoiceId, secondaryCollectionId])

  const primaryUsableVoices = React.useMemo(() => {
    return primaryCollectionVoices.filter((v) =>
      voiceMatchesSourceLanguage(voiceLanguage(v), primaryLanguageCode)
    )
  }, [primaryCollectionVoices, primaryLanguageCode])

  const secondaryUsableVoices = React.useMemo(() => {
    return secondaryCollectionVoices.filter((v) =>
      voiceMatchesSourceLanguage(voiceLanguage(v), secondaryLanguageCode)
    )
  }, [secondaryCollectionVoices, secondaryLanguageCode])

  const collectionSelectValue = selectedCollectionId ?? ALL_VOICES
  const collectionSelectLabel =
    collections.find((c) => c.id === selectedCollectionId)?.name ?? "All voices"
  const secondaryCollectionSelectValue = secondaryCollectionId ?? ALL_VOICES
  const secondaryCollectionSelectLabel =
    collections.find((c) => c.id === secondaryCollectionId)?.name ??
    "All voices"

  React.useEffect(() => {
    const session = loadKitchenSession()
    const picks = loadSavedPicks()
    setUserSources(loadUserSources())
    setSavedPicks(picks)
    setSourceMode(session.sourceMode)
    setDualLanguage(session.dualLanguage)
    const resumeMix =
      session.mixVoices && !session.dualLanguage
    setMixVoices(resumeMix)
    setSecondarySourceMode(session.secondarySourceMode)
    setPrimaryLanguageCode(session.primaryLanguageCode)
    setSecondaryLanguageCode(session.secondaryLanguageCode)
    setUseGoogleTranslate(session.useGoogleTranslate)

    const voiceIds = session.selectedVoiceIds.filter((id) =>
      voices.some((v) => v.id === id)
    )
    setSelectedVoiceIds(
      (session.dualLanguage || !resumeMix) && voiceIds.length > 1
        ? voiceIds.slice(0, 1)
        : voiceIds
    )
    const secondaryOk =
      session.secondaryVoiceId != null &&
      voices.some((v) => v.id === session.secondaryVoiceId)
    setSecondaryVoiceId(secondaryOk ? session.secondaryVoiceId : null)

    const collectionOk =
      session.selectedCollectionId != null &&
      collections.some((c) => c.id === session.selectedCollectionId)
    setSelectedCollectionId(
      collectionOk ? session.selectedCollectionId : null
    )
    const secondaryCollectionOk =
      session.secondaryCollectionId != null &&
      collections.some((c) => c.id === session.secondaryCollectionId)
    setSecondaryCollectionId(
      secondaryCollectionOk ? session.secondaryCollectionId : null
    )

    const pickOk =
      session.selectedPickId != null &&
      picks.some((p) => p.id === session.selectedPickId)
    setSelectedPickId(pickOk ? session.selectedPickId : null)

    setSelectedPlaylistId(session.selectedPlaylistId)

    if (
      pickOk &&
      session.chapterFrom != null &&
      session.chapterTo != null
    ) {
      const from = session.chapterFrom
      const to = Math.max(from, session.chapterTo)
      setChapterFrom(from)
      setChapterTo(to)
      resumeChapterPickIdRef.current = session.selectedPickId
    } else {
      resumeChapterPickIdRef.current = null
    }

    skipNextPersistRef.current = true
    setHydrated(true)
    // Resume once on mount; later changes persist via saveKitchenSession.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional mount hydrate
  }, [])

  // Drop restored voices if the catalog no longer contains them.
  React.useEffect(() => {
    if (!hydrated) return
    setSelectedVoiceIds((prev) => {
      const next = prev.filter((id) => voices.some((v) => v.id === id))
      return next.length === prev.length ? prev : next
    })
    if (
      secondaryVoiceId != null &&
      !voices.some((v) => v.id === secondaryVoiceId)
    ) {
      setSecondaryVoiceId(null)
    }
  }, [hydrated, voices, secondaryVoiceId])

  // Drop restored collections if they no longer exist.
  React.useEffect(() => {
    if (!hydrated) return
    if (
      selectedCollectionId &&
      !collections.some((c) => c.id === selectedCollectionId)
    ) {
      setSelectedCollectionId(null)
    }
    if (
      secondaryCollectionId &&
      !collections.some((c) => c.id === secondaryCollectionId)
    ) {
      setSecondaryCollectionId(null)
    }
  }, [hydrated, collections, selectedCollectionId, secondaryCollectionId])

  // Drop restored picks if the user removed them.
  React.useEffect(() => {
    if (!hydrated) return
    if (selectedPickId && !savedPicks.some((p) => p.id === selectedPickId)) {
      setSelectedPickId(null)
    }
  }, [hydrated, savedPicks, selectedPickId])

  // Drop a restored playlist if the helper no longer has it.
  React.useEffect(() => {
    if (!hydrated || !selectedPlaylistId) return
    if (playlists.length === 0) return
    if (!playlists.some((p) => p.id === selectedPlaylistId)) {
      setSelectedPlaylistId(null)
    }
  }, [hydrated, playlists, selectedPlaylistId])

  React.useEffect(() => {
    if (!hydrated) return
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false
      return
    }
    saveKitchenSession({
      selectedVoiceIds,
      secondaryVoiceId,
      selectedCollectionId,
      secondaryCollectionId,
      sourceMode,
      selectedPickId,
      selectedPlaylistId,
      dualLanguage,
      mixVoices,
      secondarySourceMode,
      primaryLanguageCode,
      secondaryLanguageCode,
      useGoogleTranslate,
      chapterFrom,
      chapterTo,
    })
  }, [
    hydrated,
    selectedVoiceIds,
    secondaryVoiceId,
    selectedCollectionId,
    secondaryCollectionId,
    sourceMode,
    selectedPickId,
    selectedPlaylistId,
    dualLanguage,
    mixVoices,
    secondarySourceMode,
    primaryLanguageCode,
    secondaryLanguageCode,
    useGoogleTranslate,
    chapterFrom,
    chapterTo,
  ])

  function togglePrimaryVoice(voiceId: string) {
    const voice = voices.find((v) => v.id === voiceId)
    if (
      voice &&
      !voiceMatchesSourceLanguage(voiceLanguage(voice), primaryLanguageCode)
    ) {
      setSubmitError("That voice does not match the source language.")
      return
    }
    if (dualLanguage || !mixVoices) {
      setSelectedVoiceIds([voiceId])
      if (secondaryVoiceId === voiceId) setSecondaryVoiceId(null)
      return
    }
    setSelectedVoiceIds((prev) => {
      if (prev.includes(voiceId)) {
        return prev.filter((id) => id !== voiceId)
      }
      return [...prev, voiceId]
    })
  }

  function enableMixVoices(next: boolean) {
    if (next && dualLanguage) {
      setSubmitError(
        "Mix voices is not available with dual language. Turn dual language off first."
      )
      return
    }
    setSubmitError(null)
    setMixVoices(next)
    if (!next) {
      setSelectedVoiceIds((prev) =>
        prev.length > 1 ? prev.slice(0, 1) : prev
      )
    }
  }

  function toggleSecondaryVoice(voiceId: string) {
    const voice = voices.find((v) => v.id === voiceId)
    if (
      voice &&
      !voiceMatchesSourceLanguage(voiceLanguage(voice), secondaryLanguageCode)
    ) {
      setSubmitError("That voice does not match the second source language.")
      return
    }
    setSecondaryVoiceId((prev) => (prev === voiceId ? null : voiceId))
    setSelectedVoiceIds((prev) => prev.filter((id) => id !== voiceId))
  }

  // Drop selections that no longer match the source language filter.
  React.useEffect(() => {
    if (!hydrated) return
    setSelectedVoiceIds((prev) => {
      const next = prev.filter((id) => {
        const voice = voices.find((v) => v.id === id)
        return (
          voice != null &&
          voiceMatchesSourceLanguage(voiceLanguage(voice), primaryLanguageCode)
        )
      })
      return next.length === prev.length ? prev : next
    })
  }, [hydrated, voices, primaryLanguageCode])

  // Drop L2 only for catalog / language / collection mismatch — never because
  // installedVoices is temporarily empty (that previously wiped + persisted null).
  React.useEffect(() => {
    if (!hydrated || !secondaryVoiceId) return
    const voice = voices.find((v) => v.id === secondaryVoiceId)
    if (
      !voice ||
      !voiceMatchesSourceLanguage(voiceLanguage(voice), secondaryLanguageCode)
    ) {
      setSecondaryVoiceId(null)
      return
    }
    if (
      secondaryCollectionId &&
      !(membershipByVoiceId[voice.id] ?? []).includes(secondaryCollectionId)
    ) {
      setSecondaryVoiceId(null)
    }
  }, [
    hydrated,
    secondaryVoiceId,
    voices,
    secondaryLanguageCode,
    secondaryCollectionId,
    membershipByVoiceId,
  ])

  function enableDualLanguage(next: boolean) {
    setDualLanguage(next)
    setSubmitError(null)
    setDualSkipPrompt(null)
    if (!next) {
      setTranslatePreview(null)
      return
    }
    // Mix voices does not combine with dual language.
    setMixVoices(false)
    setSelectedVoiceIds((prev) => (prev.length > 1 ? prev.slice(0, 1) : prev))
    setUseGoogleTranslate(true)
    if (sourceMode === "paste") {
      setSecondarySourceMode("paste")
      const l1 = primaryLanguageCode ?? "en"
      setPrimaryLanguageCode(l1)
      setSecondaryLanguageCode(
        keepOrDefaultSecondaryLanguageCode({
          current: secondaryLanguageCode,
          primaryCode: l1,
          googleTranslate: true,
        })
      )
      return
    }
    if (selectedPickSite && sourceSupportsLanguagePicker(selectedPickSite)) {
      const langs = selectableLanguages(selectedPickSite)
      const l1 =
        primaryLanguageCode &&
          langs.some((l) => l.code === primaryLanguageCode)
          ? primaryLanguageCode
          : defaultLanguageCode(selectedPickSite)
      setPrimaryLanguageCode(l1)
      setSecondarySourceMode("source")
      setSecondaryLanguageCode(
        keepOrDefaultSecondaryLanguageCode({
          current: secondaryLanguageCode,
          primaryCode: l1,
          googleTranslate: true,
          siteLanguages: langs,
        })
      )
    }
  }

  function setGoogleTranslateEnabled(next: boolean) {
    setUseGoogleTranslate(next)
    setSubmitError(null)
    if (!next) {
      setTranslatePreview(null)
      if (
        secondaryLanguageCode &&
        !PASTE_LANGUAGE_OPTIONS.some((l) => l.code === secondaryLanguageCode) &&
        !(
          selectedPickSite &&
          selectableLanguages(selectedPickSite).some(
            (l) => l.code === secondaryLanguageCode
          )
        )
      ) {
        const fallback =
          (selectedPickSite
            ? defaultOtherLanguage(
                selectedPickSite,
                primaryLanguageCode ?? defaultLanguageCode(selectedPickSite)
              )?.code
            : null) ??
          PASTE_LANGUAGE_OPTIONS.find((l) => l.code !== primaryLanguageCode)
            ?.code ??
          null
        setSecondaryLanguageCode(fallback)
      }
      return
    }
    if (
      secondaryLanguageCode &&
      !GOOGLE_TRANSLATE_LANGUAGE_OPTIONS.some(
        (l) => l.code === secondaryLanguageCode
      )
    ) {
      const other =
        GOOGLE_TRANSLATE_LANGUAGE_OPTIONS.find(
          (l) => l.code !== primaryLanguageCode
        )?.code ?? "zh"
      setSecondaryLanguageCode(other)
    }
  }

  function openAddLanguageForSite(site: ContentSource) {
    setAsideMode({ kind: "edit-source", sourceId: site.id })
  }

  React.useEffect(() => {
    if (!selectedPick) return
    // Keep hydrated From/To for this pick once; later pick/progress changes
    // still snap to lastChapter + 1.
    if (resumeChapterPickIdRef.current === selectedPick.id) {
      resumeChapterPickIdRef.current = null
      return
    }
    const next = Math.max(1, selectedPick.lastChapter + 1)
    setChapterFrom(next)
    setChapterTo(next)
  }, [selectedPick?.id, selectedPick?.lastChapter])

  const persistPicks = React.useCallback(
    (updater: (prev: SavedPick[]) => SavedPick[]) => {
      setSavedPicks((prev) => {
        const next = updater(prev)
        saveSavedPicks(next)
        return next
      })
    },
    []
  )

  const persistSources = React.useCallback(
    (updater: (prev: ContentSource[]) => ContentSource[]) => {
      setUserSources((prev) => {
        const next = updater(prev)
        saveUserSources(next)
        return next
      })
    },
    []
  )

  const pickSiteForAside = React.useMemo(() => {
    if (asideMode?.kind !== "pick") return null
    return sources.find((s) => s.id === asideMode.sourceId) ?? null
  }, [asideMode, sources])

  React.useEffect(() => {
    if (!asideMode) {
      setAside(null)
      restoreAside()
      return
    }

    releaseAside()

    if (asideMode.kind === "chooser") {
      const target = asideMode.target
      setAside(
        <KitchenAddChooserAside
          sites={sources}
          onClose={() => setAsideMode(null)}
          onChoosePick={(site) =>
            setAsideMode({
              kind: "pick",
              sourceId: site.id,
              target,
              languageCode:
                target === "secondary"
                  ? (secondaryLanguageCode ?? undefined)
                  : undefined,
            })
          }
          onChooseNewSource={() => setAsideMode({ kind: "new-source" })}
        />
      )
      return () => setAside(null)
    }

    if (asideMode.kind === "pick") {
      if (!pickSiteForAside) {
        setAside(null)
        return
      }
      const langHint = asideMode.languageCode
      setAside(
        <SavedPickAside
          key={`${pickSiteForAside.id}-${langHint ?? "default"}`}
          site={pickSiteForAside}
          initialLanguageCode={langHint}
          onClose={() => setAsideMode(null)}
          onSaved={(pick) => {
            persistPicks((prev) => [
              ...prev.filter((p) => p.id !== pick.id),
              pick,
            ])
            setSelectedPickId(pick.id)
            setSourceMode("source")
            setFromOpen(false)
            const site = sources.find((s) => s.id === pick.sourceId)
            if (site) {
              const langs = selectableLanguages(site)
              if (langs.length > 0) {
                const code =
                  primaryLanguageCode &&
                    langs.some((l) => l.code === primaryLanguageCode)
                    ? primaryLanguageCode
                    : defaultLanguageCode(site)
                setPrimaryLanguageCode(code)
                if (dualLanguage) {
                  setSecondaryLanguageCode(
                    keepOrDefaultSecondaryLanguageCode({
                      current: secondaryLanguageCode,
                      primaryCode: code,
                      googleTranslate: useGoogleTranslate,
                      siteLanguages: langs,
                    })
                  )
                  setSecondarySourceMode("source")
                }
              }
            }
            setAsideMode(null)
          }}
        />
      )
      return () => setAside(null)
    }

    if (asideMode.kind === "new-source") {
      setAside(
        <SourceEditorAside
          key="kitchen-add-source"
          editing={null}
          onClose={() => setAsideMode(null)}
          onSave={(source) => {
            persistSources((prev) => [
              ...prev.filter((s) => s.id !== source.id),
              source,
            ])
            setAsideMode(null)
          }}
        />
      )
      return () => setAside(null)
    }

    if (asideMode.kind === "edit-source") {
      const editing =
        sources.find((s) => s.id === asideMode.sourceId) ?? null
      if (!editing || editing.adapter.family === "paste") {
        setAside(null)
        return
      }
      setAside(
        <SourceEditorAside
          key={`kitchen-edit-source-${editing.id}`}
          editing={editing}
          onClose={() => setAsideMode(null)}
          onSave={(source) => {
            persistSources((prev) => [
              ...prev.filter((s) => s.id !== source.id),
              source,
            ])
            const langs = selectableLanguages(source)
            if (
              primaryLanguageCode &&
              !langs.some((l) => l.code === primaryLanguageCode) &&
              langs[0]
            ) {
              setPrimaryLanguageCode(langs[0].code)
            }
            if (
              secondaryLanguageCode &&
              !langs.some((l) => l.code === secondaryLanguageCode)
            ) {
              const other = defaultOtherLanguage(
                source,
                primaryLanguageCode ?? langs[0]?.code ?? "en"
              )
              setSecondaryLanguageCode(other?.code ?? null)
            }
            setAsideMode(null)
          }}
        />
      )
      return () => setAside(null)
    }

    if (asideMode.kind === "new-playlist") {
      setAside(
        <NewPlaylistAside
          onClose={() => setAsideMode(null)}
          onCreated={(playlist) => {
            setPlaylists((prev) => [
              playlist,
              ...prev.filter((p) => p.id !== playlist.id),
            ])
            setSelectedPlaylistId(playlist.id)
            setAsideMode(null)
          }}
        />
      )
      return () => setAside(null)
    }

    return () => setAside(null)
  }, [
    asideMode,
    sources,
    pickSiteForAside,
    persistPicks,
    persistSources,
    setAside,
    releaseAside,
    restoreAside,
    secondaryLanguageCode,
  ])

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
        setQueuePaused(false)
        setProcessed([])
        setPlaylists([])
        setModelsLoading(false)
        return
      }
      const [installed, hw, jobSnap, processedList, playlistList] =
        await Promise.all([
          fetchInstalledModels(undefined, controller.signal),
          fetchHardware(undefined, controller.signal),
          fetchJobs(undefined, controller.signal),
          fetchProcessed(undefined, controller.signal),
          fetchPlaylists(undefined, controller.signal),
        ])
      if (cancelled) return
      setInstalledModelIds(new Set((installed ?? []).map((m) => m.modelId)))
      setHardware(hw)
      setJobs((prev) => {
        const next = mergeJobsPreservingPending(prev, jobSnap?.jobs ?? [])
        jobsRef.current = next
        return next
      })
      setQueuePaused(jobSnap?.paused ?? false)
      setProcessed(processedList ?? [])
      setPlaylists(playlistList ?? [])
      setModelsLoading(false)

      // Bump Saved pick progress from succeeded tagged runs.
      if (processedList?.length) {
        setSavedPicks((prev) => {
          let changed = false
          let next = prev
          for (const item of processedList) {
            if (!item.savedPickId || item.chapter == null) continue
            const idx = next.findIndex((p) => p.id === item.savedPickId)
            if (idx < 0) continue
            const bumped = bumpSavedPickChapter(next[idx]!, item.chapter)
            if (bumped.lastChapter === next[idx]!.lastChapter) continue
            if (!changed) {
              next = [...next]
              changed = true
            }
            next[idx] = bumped
          }
          if (!changed) return prev
          saveSavedPicks(next)
          return next
        })
      }
    }

    void refresh()
    const id = window.setInterval(() => void refresh(), 2000)
    return () => {
      cancelled = true
      controller.abort()
      window.clearInterval(id)
    }
  }, [state])

  async function onInstallAligner() {
    const downloadId = `model:${QWEN_ALIGNER_MODEL_ID}`
    setInstalling(true)
    shellActivity.startDownload(
      downloadId,
      "Model install",
      QWEN_ALIGNER_MODEL_ID
    )
    const result = await installHelperModel(
      QWEN_ALIGNER_MODEL_ID,
      undefined,
      undefined,
      (progress, detail) => {
        shellActivity.updateDownload(downloadId, {
          progress,
          detail: detail
            ? `${QWEN_ALIGNER_MODEL_ID} · ${detail}`
            : QWEN_ALIGNER_MODEL_ID,
        })
      }
    )
    setInstalling(false)
    if (result.ok) {
      shellActivity.finishDownload(downloadId)
      setInstalledModelIds((prev) => new Set(prev).add(QWEN_ALIGNER_MODEL_ID))
    } else {
      shellActivity.failDownload(downloadId, result.error)
      setSubmitError(result.error)
    }
  }

  function voiceReadyError(): string | null {
    if (dualLanguage) {
      if (!primaryVoice) return "Select a primary voice first."
      if (!secondaryVoice) return "Select a secondary voice for dual language."
    } else if (selectedVoices.length === 0) {
      return "Select a voice first."
    }
    if (modelsNeeded.length > 0) {
      return "Install the voice model before processing."
    }
    if (alignerNeeded) {
      return "Install ForcedAligner for word-level timelines, or turn the option off."
    }
    if (state !== "connected")
      return "Connect the local helper to process text."
    return null
  }

  async function ensureCloneRefReady(voice: VoiceCard): Promise<string | null> {
    if (!voice.isCloned || !voice.engineVoiceId.startsWith("cb_")) {
      return null
    }
    if (!voice.hasOriginalSample) {
      return "This cloned voice has no reference audio on the site."
    }
    try {
      const res = await fetch(siteSampleUrl(voice.id, "original"))
      if (!res.ok) {
        return `Could not download clone reference (${res.status}).`
      }
      const blob = await res.blob()
      const installed = await installCloneRefOnHelper(voice.engineVoiceId, blob)
      if (!installed.ok) return installed.error
      return null
    } catch (err) {
      return err instanceof Error
        ? err.message
        : "Failed to install clone reference on helper"
    }
  }

  async function enqueueWithVoice(
    voice: VoiceCard,
    payload: {
      text: string
      sourceId?: string | null
      savedPickId?: string | null
      chapter?: number | null
    }
  ): Promise<string | null> {
    const refError = await ensureCloneRefReady(voice)
    if (refError) return refError
    const result = await createHelperJob({
      text: payload.text,
      voiceId: voice.id,
      engineVoiceId: voice.engineVoiceId,
      modelId: voice.modelId,
      sourceId: payload.sourceId ?? undefined,
      savedPickId: payload.savedPickId ?? undefined,
      chapter: payload.chapter ?? undefined,
      playlistId: selectedPlaylistId,
      wordTimestamps:
        voice.modelId === QWEN_TTS_MODEL_ID ? wordTimestamps : false,
    })
    if (!result.ok) return result.error
    setJobs((prev) => {
      const next = [
        result.job,
        ...prev.filter((j) => {
          if (j.id === result.job.id) return false
          if (!isLocalPendingJob(j)) return true
          // Replace local placeholder for this voice + chapter + pick.
          return !(
            j.voiceId === result.job.voiceId &&
            j.chapter === result.job.chapter &&
            j.savedPickId === result.job.savedPickId
          )
        }),
      ]
      jobsRef.current = next
      return next
    })
    return null
  }

  async function onSubmitPaste() {
    setSubmitError(null)
    const ready = voiceReadyError()
    if (ready) {
      setSubmitError(ready)
      return
    }
    if (dualLanguage) {
      if (sourceMode !== "paste") {
        setSubmitError(
          "Dual language paste requires Paste mode (or Source for chapters)."
        )
        return
      }
      if (!useGoogleTranslate && secondarySourceMode !== "paste") {
        setSubmitError(
          "Enable Google Translate or switch the second side to Paste."
        )
        return
      }
      if (!text.trim()) {
        setSubmitError("Paste text on the primary side.")
        return
      }
      if (!primaryVoice || !secondaryVoice) {
        setSubmitError("Select primary and secondary voices.")
        return
      }
      if (!secondaryLanguageCode) {
        setSubmitError("Choose a second language.")
        return
      }
      setBatching(true)
      const l1PendingId = dualPendingId("l1", "paste")
      const l2PendingId = dualPendingId("l2", "paste")
      const clearPastePendings = () => {
        setJobs((prev) => {
          const next = removePendingIds(prev, [l1PendingId, l2PendingId])
          jobsRef.current = next
          return next
        })
      }
      try {
        const l1Text = text.trim()
        if (useGoogleTranslate) {
          setJobs((prev) => {
            const next = upsertPendingJobs(prev, [
              makePendingJob({
                id: l1PendingId,
                chapter: null,
                voiceId: primaryVoice.id,
                savedPickId: null,
                sourceId: null,
                phase: "queued",
              }),
              makePendingJob({
                id: l2PendingId,
                chapter: null,
                voiceId: secondaryVoice.id,
                savedPickId: null,
                sourceId: null,
                phase: "translating",
              }),
            ])
            jobsRef.current = next
            return next
          })
          const l1Err = await enqueueWithVoice(primaryVoice, { text: l1Text })
          if (l1Err) {
            clearPastePendings()
            setSubmitError(l1Err)
            return
          }
          flushSync(() => {
            setJobs((prev) => {
              const next = setPendingPhase(prev, l2PendingId, "translating", 0)
              jobsRef.current = next
              return next
            })
          })
          const translated = await translateWithProgress(
            l1Text,
            secondaryLanguageCode,
            (progress) => {
              flushSync(() => {
                setJobs((prev) => {
                  const next = setPendingPhase(
                    prev,
                    l2PendingId,
                    "translating",
                    progress
                  )
                  jobsRef.current = next
                  return next
                })
              })
            }
          )
          if (!translated.ok) {
            clearPastePendings()
            setSubmitError(`L2 translate failed: ${translated.error}`)
            return
          }
          const l2Err = await enqueueWithVoice(secondaryVoice, {
            text: translated.text,
          })
          if (l2Err) {
            clearPastePendings()
            setSubmitError(l2Err)
          }
          return
        }
        const l2Text = secondaryText.trim()
        if (!l2Text) {
          setSubmitError(
            "Paste L2 text, or enable Google Translate to translate from L1."
          )
          return
        }
        setJobs((prev) => {
          const next = upsertPendingJobs(prev, [
            makePendingJob({
              id: l1PendingId,
              chapter: null,
              voiceId: primaryVoice.id,
              savedPickId: null,
              sourceId: null,
              phase: "queued",
            }),
            makePendingJob({
              id: l2PendingId,
              chapter: null,
              voiceId: secondaryVoice.id,
              savedPickId: null,
              sourceId: null,
              phase: "queued",
            }),
          ])
          jobsRef.current = next
          return next
        })
        const l1Err = await enqueueWithVoice(primaryVoice, { text: l1Text })
        if (l1Err) {
          clearPastePendings()
          setSubmitError(l1Err)
          return
        }
        const l2Err = await enqueueWithVoice(secondaryVoice, { text: l2Text })
        if (l2Err) {
          clearPastePendings()
          setSubmitError(l2Err)
        }
      } finally {
        setBatching(false)
      }
      return
    }
    if (!text.trim()) {
      setSubmitError("Paste some text to process.")
      return
    }
    // Mix voices: paste uses the first selected voice only.
    const voice = selectedVoices[0]!
    const err = await enqueueWithVoice(voice, { text: text.trim() })
    if (err) setSubmitError(err)
  }

  async function fetchChapterRangeMeta(): Promise<{
    from: number
    to: number
  } | null> {
    if (!selectedPick || !selectedPickSite) {
      setSubmitError("Choose a Saved pick first.")
      return null
    }
    if (
      selectedPickSite.adapter.family !== "api" &&
      selectedPickSite.adapter.family !== "scrape"
    ) {
      setSubmitError("This site cannot fetch chapters.")
      return null
    }
    const from = Math.trunc(chapterFrom)
    const to = Math.trunc(chapterTo)
    if (
      !Number.isFinite(from) ||
      !Number.isFinite(to) ||
      from < 1 ||
      to < from
    ) {
      setSubmitError("Chapter range must satisfy 1 ≤ from ≤ to.")
      return null
    }
    return { from, to }
  }

  async function onPreviewChapter() {
    setSubmitError(null)
    setTranslatePreview(null)
    const range = await fetchChapterRangeMeta()
    if (!range || !selectedPick || !selectedPickSite) return
    setPreviewing(true)
    try {
      const l1Translate = chapterTranslateCode({
        source: selectedPickSite,
        languageCode: primaryLanguageCode,
      })
      const chapter = await helperFetchChapter({
        adapter: selectedPickSite.adapter as unknown as Record<string, unknown>,
        novelKey: selectedPick.novelKey,
        chapter: range.from,
        languageCode: l1Translate,
      })
      if (!chapter.ok) {
        setFetchPreview(null)
        setSubmitError(`Chapter ${range.from}: ${chapter.error}`)
        return
      }
      setFetchPreview({
        chapter: range.from,
        title: chapter.title,
        text: chapter.text,
      })
      const l2NeedsTranslate =
        dualLanguage &&
        secondaryLanguageCode &&
        isTranslateLanguage(
          selectedPickSite,
          secondaryLanguageCode,
          useGoogleTranslate
        )
      if (l2NeedsTranslate && secondaryLanguageCode) {
        const translated = await helperFetchChapter({
          adapter: selectedPickSite.adapter as unknown as Record<
            string,
            unknown
          >,
          novelKey: selectedPick.novelKey,
          chapter: range.from,
          languageCode: secondaryLanguageCode,
        })
        if (!translated.ok) {
          setSubmitError(`L2 translate preview failed: ${translated.error}`)
          return
        }
        setTranslatePreview({
          chapter: range.from,
          languageCode: secondaryLanguageCode,
          text: translated.text,
        })
      }
    } finally {
      setPreviewing(false)
    }
  }

  async function removeQueueJobs(ids: string[]) {
    for (const id of ids) {
      const result = await removeHelperJob(id)
      if (result.ok) {
        setJobs((prev) => {
          const next = prev.filter((j) => j.id !== result.jobId)
          jobsRef.current = next
          return next
        })
      }
    }
  }

  async function processDualChapterRange(
    from: number,
    to: number,
    opts?: { allowDupChapter?: number }
  ) {
    if (!selectedPick || !selectedPickSite || !primaryVoice || !secondaryVoice) {
      return
    }
    if (!secondaryLanguageCode) {
      setSubmitError("Choose a second language.")
      return
    }
    const l2Translate = chapterTranslateCode({
      source: selectedPickSite,
      languageCode: secondaryLanguageCode,
      forceGoogleTranslate: useGoogleTranslate,
    })
    if (!l2Translate) {
      setSubmitError(
        "Enable Google Translate, pick a #langselector language on the source, or paste L2 text."
      )
      return
    }
    setBatching(true)
    setDualSkipPrompt(null)
    setChapterDupPrompt(null)
    try {
      for (let n = from; n <= to; n++) {
        const existing = queueJobsForChapter(
          jobsRef.current,
          selectedPick.id,
          n
        ).filter((j) => !isLocalPendingJob(j))
        if (existing.length > 0 && opts?.allowDupChapter !== n) {
          // Dual pair: both L1 and L2 mono jobs for this chapter.
          setChapterDupPrompt({
            chapter: n,
            existingIds: existing.map((j) => j.id),
            mode: "dual",
            from: n,
            to,
            chapterIndex: 0,
          })
          return
        }

        const l1PendingId = dualPendingId("l1", n)
        const l2PendingId = dualPendingId("l2", n)
        const clearChapterPendings = () => {
          setJobs((prev) => {
            const next = removePendingIds(prev, [l1PendingId, l2PendingId])
            jobsRef.current = next
            return next
          })
        }

        // Both voice queues light up immediately.
        setJobs((prev) => {
          const next = upsertPendingJobs(prev, [
            makePendingJob({
              id: l1PendingId,
              chapter: n,
              voiceId: primaryVoice.id,
              savedPickId: selectedPick.id,
              sourceId: selectedPick.sourceId,
              phase: "fetching",
            }),
            makePendingJob({
              id: l2PendingId,
              chapter: n,
              voiceId: secondaryVoice.id,
              savedPickId: selectedPick.id,
              sourceId: selectedPick.sourceId,
              phase: "waiting_for_fetch",
            }),
          ])
          jobsRef.current = next
          return next
        })

        const l1Translate = chapterTranslateCode({
          source: selectedPickSite,
          languageCode: primaryLanguageCode,
        })
        const primaryChapter = await helperFetchChapter({
          adapter: selectedPickSite.adapter as unknown as Record<
            string,
            unknown
          >,
          novelKey: selectedPick.novelKey,
          chapter: n,
          languageCode: l1Translate,
        })
        if (!primaryChapter.ok) {
          clearChapterPendings()
          setBatching(false)
          setDualSkipPrompt({
            chapter: n,
            message: `Chapter ${n} could not be fetched: ${primaryChapter.error}`,
            resumeFrom: n + 1,
            to,
          })
          return
        }
        setFetchPreview({
          chapter: n,
          title: primaryChapter.title,
          text: primaryChapter.text,
        })

        const l1Err = await enqueueWithVoice(primaryVoice, {
          text: primaryChapter.text,
          sourceId: selectedPick.sourceId,
          savedPickId: selectedPick.id,
          chapter: n,
        })
        if (l1Err) {
          clearChapterPendings()
          setSubmitError(`Chapter ${n} L1: ${l1Err}`)
          return
        }

        flushSync(() => {
          setJobs((prev) => {
            const next = setPendingPhase(prev, l2PendingId, "translating", 0)
            jobsRef.current = next
            return next
          })
        })
        // L2: dedicated scrape+translate fetch (langselector / Google path).
        const translatedChapter = await helperFetchChapter({
          adapter: selectedPickSite.adapter as unknown as Record<
            string,
            unknown
          >,
          novelKey: selectedPick.novelKey,
          chapter: n,
          languageCode: l2Translate,
        })
        if (!translatedChapter.ok) {
          clearChapterPendings()
          setSubmitError(
            `Chapter ${n} L2 translate failed: ${translatedChapter.error}`
          )
          return
        }
        flushSync(() => {
          setJobs((prev) => {
            const next = setPendingPhase(prev, l2PendingId, "translating", 1)
            jobsRef.current = next
            return next
          })
        })
        const translated = {
          ok: true as const,
          text: translatedChapter.text,
        }

        const l2Err = await enqueueWithVoice(secondaryVoice, {
          text: translated.text,
          sourceId: selectedPick.sourceId,
          savedPickId: selectedPick.id,
          chapter: n,
        })
        if (l2Err) {
          clearChapterPendings()
          setSubmitError(`Chapter ${n} L2: ${l2Err}`)
          return
        }
      }
    } finally {
      setBatching(false)
    }
  }

  async function processSingleChapterRange(
    from: number,
    to: number,
    chapterIndexStart: number,
    opts?: { allowDupChapter?: number }
  ) {
    if (!selectedPick || !selectedPickSite) return
    setBatching(true)
    setChapterDupPrompt(null)
    try {
      let chapterIndex = chapterIndexStart
      for (let n = from; n <= to; n++) {
        const existing = queueJobsForChapter(
          jobsRef.current,
          selectedPick.id,
          n
        )
        if (existing.length > 0 && opts?.allowDupChapter !== n) {
          setChapterDupPrompt({
            chapter: n,
            existingIds: existing.map((j) => j.id),
            mode: "single",
            from: n,
            to,
            chapterIndex,
          })
          return
        }

        const chapter = await helperFetchChapter({
          adapter: selectedPickSite.adapter as unknown as Record<
            string,
            unknown
          >,
          novelKey: selectedPick.novelKey,
          chapter: n,
          languageCode: chapterTranslateCode({
            source: selectedPickSite,
            languageCode: primaryLanguageCode,
          }),
        })
        if (!chapter.ok) {
          setSubmitError(`Chapter ${n}: ${chapter.error}`)
          return
        }
        setFetchPreview({
          chapter: n,
          title: chapter.title,
          text: chapter.text,
        })
        const voice = voiceForChapterIndex(selectedVoices, chapterIndex)
        chapterIndex += 1
        if (!voice) {
          setSubmitError("Select a voice first.")
          return
        }
        const err = await enqueueWithVoice(voice, {
          text: chapter.text,
          sourceId: selectedPick.sourceId,
          savedPickId: selectedPick.id,
          chapter: n,
        })
        if (err) {
          setSubmitError(`Chapter ${n}: ${err}`)
          return
        }
      }
    } finally {
      setBatching(false)
    }
  }

  async function onSubmitChapters() {
    setSubmitError(null)
    setDualSkipPrompt(null)
    setChapterDupPrompt(null)
    const ready = voiceReadyError()
    if (ready) {
      setSubmitError(ready)
      return
    }
    const range = await fetchChapterRangeMeta()
    if (!range || !selectedPick || !selectedPickSite) return

    if (dualLanguage) {
      if (sourceMode !== "source") {
        setSubmitError(
          "Dual language chapter ranges need Source mode (or Paste for a one-shot)."
        )
        return
      }
      if (
        !isTranslateLanguage(
          selectedPickSite,
          secondaryLanguageCode,
          useGoogleTranslate
        )
      ) {
        setSubmitError(
          "Enable Google Translate, pick a #langselector language on the source, or paste L2 text."
        )
        return
      }
      await processDualChapterRange(range.from, range.to)
      return
    }

    await processSingleChapterRange(range.from, range.to, 0)
  }

  async function resolveChapterDup(action: "new" | "redo") {
    if (!chapterDupPrompt) return
    const prompt = chapterDupPrompt
    setChapterDupPrompt(null)
    setSubmitError(null)
    if (action === "redo") {
      await removeQueueJobs(prompt.existingIds)
    }
    const opts = { allowDupChapter: prompt.chapter }
    if (prompt.mode === "dual") {
      await processDualChapterRange(prompt.from, prompt.to, opts)
      return
    }
    await processSingleChapterRange(
      prompt.from,
      prompt.to,
      prompt.chapterIndex,
      opts
    )
  }

  const activeJobs = React.useMemo(
    () => jobs.filter((j) => j.status !== "succeeded"),
    [jobs]
  )
  const jobsByVoice = React.useMemo(
    () => groupJobsByVoiceId(activeJobs),
    [activeJobs]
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

  function itemTitle(item: HelperProcessedItem): string {
    return processedItemTitle(item, {
      sourceName: item.sourceId
        ? (sourceNameById.get(item.sourceId) ?? null)
        : null,
      voiceName: voices.find((v) => v.id === item.voiceId)?.name ?? null,
    })
  }

  function openPlayerPreview() {
    if (!playingItem) {
      setSubmitError("Process something first to open the player.")
      return
    }
    setSubmitError(null)
    setAsideMode(null)
    openItem(
      playingItem,
      itemTitle(playingItem),
      processed.map((item) => ({ id: item.id, title: itemTitle(item) }))
    )
  }

  const selectedPlaylist =
    selectedPlaylistId != null
      ? (playlists.find((p) => p.id === selectedPlaylistId) ?? null)
      : null
  const playlistSelectValue = selectedPlaylist
    ? selectedPlaylist.id
    : NONE_PLAYLIST
  const playlistSelectLabel = selectedPlaylist?.name ?? "No playlist"

  return (
    <div
      className="-m-6 flex min-h-[calc(100svh-4rem)] flex-col gap-4 p-6 md:flex-row md:gap-0 md:divide-x md:divide-border"
      data-testid="kitchen-board"
    >
      <section
        className="flex min-h-0 flex-1 flex-col gap-3 md:pr-4"
        data-testid="kitchen-voices"
      >
        <div className="grid gap-1.5">
          <Select
            value={collectionSelectValue}
            onValueChange={(next) => {
              if (next == null) return
              const id = String(next)
              setSelectedCollectionId(id === ALL_VOICES ? null : id)
            }}
          >
            <SelectTrigger
              data-testid="kitchen-voices-collection"
              aria-label="Voice collection"
              className="w-full font-heading text-sm font-medium"
            >
              <SelectValue placeholder="All voices">
                {collectionSelectLabel}
              </SelectValue>
            </SelectTrigger>
            <SelectContent
              align="start"
              alignItemWithTrigger={false}
              className="min-w-48"
            >
              <SelectItem value={ALL_VOICES}>All voices</SelectItem>
              {collections.map((collection) => (
                <SelectItem key={collection.id} value={collection.id}>
                  {collection.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs text-muted-foreground">
          {modelsLoading
            ? "Checking installed models…"
            : state !== "connected"
              ? "Connect the helper to see installed-model voices."
              : primaryLanguageCode
                ? `${primaryUsableVoices.length} voices for ${primaryLanguageCode}${dualLanguage
                  ? " · L1"
                  : mixVoices && selectedVoiceIds.length > 1
                    ? ` · ${selectedVoiceIds.length} selected (mix)`
                    : ""
                }`
                : dualLanguage
                  ? `${primaryUsableVoices.length} voices · L1`
                  : mixVoices && selectedVoiceIds.length > 1
                    ? `${primaryUsableVoices.length} voices · ${selectedVoiceIds.length} selected (mix)`
                    : `${primaryUsableVoices.length} voices ready`}
        </p>
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div
            className={cn(
              "min-h-0 space-y-2 overflow-y-auto",
              dualLanguage ? "max-h-[50%] flex-1" : "flex-1"
            )}
            data-testid="kitchen-voices-primary"
          >
            {primaryUsableVoices.length === 0 &&
              state === "connected" &&
              !modelsLoading ? (
              <p className="text-sm text-muted-foreground">
                {primaryLanguageCode
                  ? `No installed voices match source language (${primaryLanguageCode}).`
                  : "No voices ready."}
              </p>
            ) : null}
            {primaryUsableVoices.map((voice) => {
              const gender = voiceGender(voice)
              const language = voiceLanguage(voice)
              const meta = [gender, language].filter(Boolean).join(" · ")
              const kind = sampleKindFor(voice)
              const sampleKey = kind ? samplePlayerKey(voice.id, kind) : null
              const samplePlaying =
                sampleKey != null &&
                samplePlayer.playing &&
                samplePlayer.activeKey === sampleKey
              const selected = selectedVoiceIds.includes(voice.id)
              return (
                <div
                  key={voice.id}
                  data-testid={`kitchen-voice-${voice.engineVoiceId}`}
                  className={cn(
                    "flex w-full items-center gap-1 rounded-lg border transition-colors",
                    selected
                      ? "border-primary bg-muted"
                      : "border-border hover:bg-muted/50"
                  )}
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 flex-col gap-0.5 px-3 py-2 text-left text-sm"
                    onClick={() => {
                      const alreadySelected = selected
                      togglePrimaryVoice(voice.id)
                      if (!kind) return
                      if (alreadySelected && samplePlaying) return
                      void samplePlayer.play(voice.id, kind, voice.name)
                    }}
                  >
                    <span className="font-medium text-foreground">
                      {voice.name}
                      {!dualLanguage &&
                        mixVoices &&
                        selectedVoiceIds.length > 1 &&
                        selected
                        ? ` · Q${selectedVoiceIds.indexOf(voice.id) + 1}`
                        : null}
                    </span>
                    {meta ? (
                      <span className="text-xs text-muted-foreground">
                        {meta}
                      </span>
                    ) : null}
                  </button>
                  {kind ? (
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="mr-1.5 shrink-0"
                      aria-label={
                        samplePlaying
                          ? `Pause ${voice.name} sample`
                          : `Play ${voice.name} sample`
                      }
                      data-testid={`kitchen-voice-play-${voice.engineVoiceId}`}
                      onClick={() => {
                        togglePrimaryVoice(voice.id)
                        void samplePlayer.toggle(voice.id, kind, voice.name)
                      }}
                    >
                      <HugeiconsIcon
                        icon={samplePlaying ? PauseIcon : PlayIcon}
                        strokeWidth={2}
                      />
                    </Button>
                  ) : null}
                </div>
              )
            })}
          </div>
          {dualLanguage ? (
            <div
              className="flex min-h-0 max-h-[50%] flex-1 flex-col gap-2 border-t border-border pt-3"
              data-testid="kitchen-voices-secondary"
            >
              <div className="grid shrink-0 gap-1.5">
                <Select
                  value={secondaryCollectionSelectValue}
                  onValueChange={(next) => {
                    if (next == null) return
                    const id = String(next)
                    setSecondaryCollectionId(id === ALL_VOICES ? null : id)
                  }}
                >
                  <SelectTrigger
                    data-testid="kitchen-voices-secondary-collection"
                    aria-label="Secondary voice collection"
                    className="w-full font-heading text-sm font-medium"
                  >
                    <SelectValue placeholder="All voices">
                      {secondaryCollectionSelectLabel}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    align="start"
                    alignItemWithTrigger={false}
                    className="min-w-48"
                  >
                    <SelectItem value={ALL_VOICES}>All voices</SelectItem>
                    {collections.map((collection) => (
                      <SelectItem key={collection.id} value={collection.id}>
                        {collection.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p className="shrink-0 text-xs text-muted-foreground">
                {secondaryLanguageCode
                  ? `L2 · ${secondaryUsableVoices.length} voices for ${secondaryLanguageCode}`
                  : `L2 · ${secondaryUsableVoices.length} voices`}
              </p>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
                {secondaryUsableVoices.length === 0 &&
                  state === "connected" &&
                  !modelsLoading ? (
                  <p className="text-sm text-muted-foreground">
                    {secondaryLanguageCode
                      ? `No installed voices match second language (${secondaryLanguageCode}).`
                      : "No voices ready."}
                  </p>
                ) : null}
                {secondaryUsableVoices.map((voice) => {
                  const gender = voiceGender(voice)
                  const language = voiceLanguage(voice)
                  const meta = [gender, language].filter(Boolean).join(" · ")
                  const kind = sampleKindFor(voice)
                  const sampleKey = kind
                    ? samplePlayerKey(voice.id, kind)
                    : null
                  const samplePlaying =
                    sampleKey != null &&
                    samplePlayer.playing &&
                    samplePlayer.activeKey === sampleKey
                  const selected = secondaryVoiceId === voice.id
                  return (
                    <div
                      key={voice.id}
                      data-testid={`kitchen-secondary-voice-${voice.engineVoiceId}`}
                      className={cn(
                        "flex w-full items-center gap-1 rounded-lg border transition-colors",
                        selected
                          ? "border-primary bg-muted"
                          : "border-border hover:bg-muted/50"
                      )}
                    >
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 flex-col gap-0.5 px-3 py-2 text-left text-sm"
                        onClick={() => {
                          const alreadySelected = selected
                          toggleSecondaryVoice(voice.id)
                          if (!kind) return
                          if (alreadySelected && samplePlaying) return
                          void samplePlayer.play(voice.id, kind, voice.name)
                        }}
                      >
                        <span className="font-medium text-foreground">
                          {voice.name}
                        </span>
                        {meta ? (
                          <span className="text-xs text-muted-foreground">
                            {meta}
                          </span>
                        ) : null}
                      </button>
                      {kind ? (
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          className="mr-1.5 shrink-0"
                          aria-label={
                            samplePlaying
                              ? `Pause ${voice.name} sample`
                              : `Play ${voice.name} sample`
                          }
                          data-testid={`kitchen-secondary-voice-play-${voice.engineVoiceId}`}
                          onClick={() => {
                            toggleSecondaryVoice(voice.id)
                            void samplePlayer.toggle(voice.id, kind, voice.name)
                          }}
                        >
                          <HugeiconsIcon
                            icon={samplePlaying ? PauseIcon : PlayIcon}
                            strokeWidth={2}
                          />
                        </Button>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>
        <label
          className="flex cursor-pointer items-center gap-2 text-sm"
          data-testid="kitchen-word-timestamps"
        >
          <Checkbox
            checked={wordTimestamps}
            onCheckedChange={(checked) =>
              setWordTimestamps(checked === true)
            }
          />
          <span>Word-level timeline (ForcedAligner)</span>
        </label>
        {alignerNeeded ? (
          <div
            className="rounded-lg border border-border bg-muted/40 p-3"
            data-testid="kitchen-aligner-install-prompt"
          >
            <p className="text-sm font-medium">
              Install {QWEN_ALIGNER_MODEL.name}
            </p>
            <p className="text-xs text-muted-foreground">
              Size: {formatModelSize(QWEN_ALIGNER_MODEL.sizeBytes)}
            </p>
            <p className="text-xs text-muted-foreground">
              {QWEN_ALIGNER_MODEL.hardwareRequirements}
            </p>
            <Button
              type="button"
              className="mt-2"
              disabled={installing || state !== "connected"}
              onClick={() => void onInstallAligner()}
            >
              {installing
                ? "Installing…"
                : `Install ${QWEN_ALIGNER_MODEL.name}`}
            </Button>
          </div>
        ) : null}
      </section>

      <section
        className="flex min-h-0 flex-1 flex-col gap-3 md:px-4"
        data-testid="kitchen-source"
      >
        <div className="flex items-center justify-between gap-2">
          <SectionHeading
            href="/processed/sources"
            testId="kitchen-source-link"
          >
            Source
          </SectionHeading>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {primaryLanguageCode ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                data-testid="kitchen-source-clear"
                disabled={batching || previewing}
                onClick={() => {
                  setPrimaryLanguageCode(null)
                  setSubmitError(null)
                }}
              >
                <HugeiconsIcon
                  icon={Cancel01Icon}
                  strokeWidth={2}
                  data-icon="inline-start"
                />
                Clear
              </Button>
            ) : null}
            {sourceMode === "source" ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-testid="kitchen-preview-chapter"
                disabled={batching || previewing || !selectedPick}
                onClick={() => void onPreviewChapter()}
              >
                <HugeiconsIcon
                  icon={ViewIcon}
                  strokeWidth={2}
                  data-icon="inline-start"
                />
                {previewing ? "Previewing…" : "Preview"}
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              data-testid="kitchen-process"
              disabled={batching || previewing}
              onClick={() => {
                if (dualLanguage) {
                  if (sourceMode === "paste") {
                    void onSubmitPaste()
                    return
                  }
                  void onSubmitChapters()
                  return
                }
                void (sourceMode === "paste"
                  ? onSubmitPaste()
                  : onSubmitChapters())
              }}
            >
              <HugeiconsIcon
                icon={AiAudioIcon}
                strokeWidth={2}
                data-icon="inline-start"
              />
              {batching ? "Fetching…" : "Process"}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex w-fit rounded-lg border border-border bg-muted/40 p-0.5"
            data-testid="kitchen-source-mode"
            role="group"
            aria-label="Source mode"
          >
            {(
              [
                ["paste", "Paste"],
                ["source", "Source"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                data-testid={`kitchen-mode-${value}`}
                aria-pressed={sourceMode === value}
                onClick={() => setSourceMode(value)}
                className={cn(
                  "rounded-md px-3 py-1 text-sm transition-colors",
                  sourceMode === value
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            data-testid="kitchen-dual-language"
            aria-pressed={dualLanguage}
            aria-disabled={!dualAvailable && !dualLanguage}
            title={
              dualLanguage
                ? "Turn off dual language"
                : dualUnavailableReason ??
                "Process the same chapters from a second language source"
            }
            onClick={() => {
              if (!dualLanguage && !dualAvailable) {
                setSubmitError(
                  dualUnavailableReason ??
                  "Dual language is not available right now."
                )
                return
              }
              setSubmitError(null)
              enableDualLanguage(!dualLanguage)
            }}
            className={cn(
              "rounded-md border px-3 py-1 text-sm transition-colors",
              dualLanguage
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:text-foreground",
              !dualAvailable && !dualLanguage && "opacity-50"
            )}
          >
            Dual language
          </button>
          <button
            type="button"
            data-testid="kitchen-mix-voices"
            aria-pressed={mixVoices}
            aria-disabled={dualLanguage}
            title={
              dualLanguage
                ? "Mix voices is not available with dual language"
                : mixVoices
                  ? "Turn off mix voices"
                  : "Distribute chapters equally across selected voices"
            }
            onClick={() => enableMixVoices(!mixVoices)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-3 py-1 text-sm transition-colors",
              mixVoices && !dualLanguage
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:text-foreground",
              dualLanguage && "opacity-50"
            )}
          >
            Mix voices
            <Tooltip>
              <TooltipTrigger
                render={
                  <span
                    role="img"
                    data-testid="kitchen-mix-voices-info"
                    aria-label="About mix voices"
                    className="inline-flex"
                    onClick={(event) => event.stopPropagation()}
                    onPointerDown={(event) => event.stopPropagation()}
                  />
                }
              >
                <HugeiconsIcon
                  icon={InformationCircleIcon}
                  strokeWidth={2}
                  className="size-3.5 opacity-80"
                />
              </TooltipTrigger>
              <TooltipContent className="max-w-xs text-left">
                Chapters are distributed equally across the voices you select.
                Mix voices is not supported with dual language.
              </TooltipContent>
            </Tooltip>
          </button>
        </div>
        {!dualLanguage && dualUnavailableReason && sourceMode === "source" ? (
          <p
            className="text-xs text-muted-foreground"
            data-testid="kitchen-dual-language-hint"
          >
            Dual language: {dualUnavailableReason}
          </p>
        ) : null}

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

        <div className="grid gap-1.5" data-testid="kitchen-playlist">
          <Label htmlFor="kitchen-playlist" className="text-xs text-muted-foreground">
            Save to playlist
          </Label>
          <Select
            value={playlistSelectValue}
            onValueChange={(next) => {
              if (next == null) return
              const id = String(next)
              if (id === NEW_PLAYLIST) {
                setAsideMode({ kind: "new-playlist" })
                return
              }
              setSelectedPlaylistId(id === NONE_PLAYLIST ? null : id)
            }}
          >
            <SelectTrigger
              id="kitchen-playlist"
              data-testid="kitchen-playlist-trigger"
              disabled={state !== "connected"}
              className="w-full"
            >
              <SelectValue placeholder="No playlist">
                {playlistSelectLabel}
              </SelectValue>
            </SelectTrigger>
            <SelectContent
              align="start"
              alignItemWithTrigger={false}
              className="min-w-48"
            >
              <SelectItem value={NONE_PLAYLIST}>No playlist</SelectItem>
              {playlists.map((playlist) => (
                <SelectItem key={playlist.id} value={playlist.id}>
                  {playlist.name}
                </SelectItem>
              ))}
              <SelectItem value={NEW_PLAYLIST}>New playlist…</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {sourceMode === "paste" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <div
              className="grid gap-1.5"
              data-testid="kitchen-primary-language"
            >
              <Label
                htmlFor="kitchen-paste-lang"
                className="text-xs text-muted-foreground"
              >
                Language
              </Label>
              <Select
                value={primaryLanguageCode}
                onValueChange={(next) => {
                  if (next == null) return
                  const code = String(next)
                  if (code === "__add_lang__") return
                  setPrimaryLanguageCode(code)
                }}
              >
                <SelectTrigger
                  id="kitchen-paste-lang"
                  data-testid="kitchen-primary-lang-trigger"
                  className="w-full"
                >
                  <SelectValue placeholder="Language…">
                    {primaryLangOptions.find(
                      (l) => l.code === primaryLanguageCode
                    )?.label ?? "Language…"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  {primaryLangOptions.map((lang) => (
                    <SelectItem key={lang.code} value={lang.code}>
                      {lang.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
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
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-end gap-2">
              <div className="relative min-w-0 flex-1" data-testid="kitchen-from">
                <Label className="mb-1.5 block text-xs text-muted-foreground">
                  From
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-between font-normal"
                  data-testid="kitchen-from-trigger"
                  disabled={!hydrated}
                  onClick={() => setFromOpen((o) => !o)}
                >
                  <span className="truncate">
                    {selectedPick
                      ? `${selectedPick.title} · ${selectedPick.siteName}`
                      : "Choose a Saved pick…"}
                  </span>
                  <span className="text-muted-foreground">▾</span>
                </Button>
                {fromOpen ? (
                  <div
                    className="absolute z-20 mt-1 w-full rounded-lg border border-border bg-background p-2 shadow-md"
                    data-testid="kitchen-from-menu"
                  >
                    <Input
                      value={fromFilter}
                      onChange={(e) => setFromFilter(e.target.value)}
                      placeholder="Search picks…"
                      aria-label="Filter saved picks"
                      data-testid="kitchen-from-filter"
                      className="mb-2"
                    />
                    <div className="max-h-48 space-y-0.5 overflow-y-auto">
                      {filteredPicks.map((pick) => (
                        <button
                          key={pick.id}
                          type="button"
                          data-testid={`kitchen-from-pick-${pick.id}`}
                          onClick={() => {
                            setSelectedPickId(pick.id)
                            setFromOpen(false)
                            setFromFilter("")
                            const site = sources.find(
                              (s) => s.id === pick.sourceId
                            )
                            if (site) {
                              const langs = selectableLanguages(site)
                              const code =
                                primaryLanguageCode &&
                                  langs.some((l) => l.code === primaryLanguageCode)
                                  ? primaryLanguageCode
                                  : defaultLanguageCode(site)
                              setPrimaryLanguageCode(code)
                              if (
                                dualLanguage &&
                                sourceSupportsLanguagePicker(site)
                              ) {
                                setSecondaryLanguageCode(
                                  keepOrDefaultSecondaryLanguageCode({
                                    current: secondaryLanguageCode,
                                    primaryCode: code,
                                    googleTranslate: useGoogleTranslate,
                                    siteLanguages: langs,
                                  })
                                )
                                setSecondarySourceMode("source")
                              }
                            }
                          }}
                          className={cn(
                            "flex w-full flex-col rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
                            selectedPickId === pick.id && "bg-muted"
                          )}
                        >
                          <span className="font-medium">{pick.title}</span>
                          <span className="text-xs text-muted-foreground">
                            {pick.siteName} · {pick.lastChapter} ch done
                          </span>
                        </button>
                      ))}
                      {filteredPicks.length === 0 ? (
                        <p className="px-2 py-2 text-xs text-muted-foreground">
                          {dualLanguage
                            ? "No multi-language Saved picks yet."
                            : "No Saved picks yet."}
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      data-testid="kitchen-from-add-new"
                      onClick={() => {
                        setFromOpen(false)
                        setAsideMode({ kind: "chooser", target: "primary" })
                      }}
                      className="mt-1 w-full rounded-md border border-dashed border-border px-2 py-2 text-left text-sm font-medium hover:bg-muted"
                    >
                      + add new
                    </button>
                  </div>
                ) : null}
              </div>
              <div
                className="w-40 shrink-0"
                data-testid="kitchen-primary-language"
              >
                <Label
                  htmlFor="kitchen-source-lang"
                  className="mb-1.5 block text-xs text-muted-foreground"
                >
                  Language
                </Label>
                <Select
                  value={primaryLanguageCode}
                  onValueChange={(next) => {
                    if (next == null) return
                    const code = String(next)
                    if (code === "__add_lang__") {
                      if (selectedPickSite) {
                        openAddLanguageForSite(selectedPickSite)
                      }
                      return
                    }
                    setPrimaryLanguageCode(code)
                    if (
                      dualLanguage &&
                      selectedPickSite &&
                      code === secondaryLanguageCode
                    ) {
                      const other = defaultOtherLanguage(
                        selectedPickSite,
                        code
                      )
                      setSecondaryLanguageCode(other?.code ?? null)
                    }
                  }}
                >
                  <SelectTrigger
                    id="kitchen-source-lang"
                    data-testid="kitchen-primary-lang-trigger"
                    className="w-full"
                    disabled={!selectedPick}
                  >
                    <SelectValue placeholder="Lang…">
                      {primaryLangOptions.find(
                        (l) => l.code === primaryLanguageCode
                      )?.label ?? "Lang…"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent align="end" alignItemWithTrigger={false}>
                    {primaryLangOptions.map((lang) => (
                      <SelectItem key={lang.code} value={lang.code}>
                        {lang.label}
                      </SelectItem>
                    ))}
                    {selectedPickSite ? (
                      <SelectItem value="__add_lang__">
                        + add new lang
                      </SelectItem>
                    ) : null}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {selectedPick ? (
              <div
                className="rounded-lg border border-border bg-muted/30 p-3"
                data-testid="kitchen-pick-progress"
              >
                <p className="text-sm font-medium text-foreground">
                  {selectedPick.title}
                </p>
                <p className="text-xs text-muted-foreground">
                  {selectedPick.siteName}
                  {primaryLanguageCode
                    ? ` · ${selectedPickSite
                      ? languageLabel(
                        selectedPickSite,
                        primaryLanguageCode
                      )
                      : primaryLanguageCode
                    }`
                    : ""}{" "}
                  · {selectedPick.lastChapter} chapters done
                </p>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <div className="grid gap-1">
                    <Label htmlFor="kitchen-chapter-from" className="text-xs">
                      From
                    </Label>
                    <Input
                      id="kitchen-chapter-from"
                      data-testid="kitchen-chapter-from"
                      type="number"
                      min={1}
                      value={chapterFrom}
                      onChange={(e) =>
                        setChapterFrom(Number(e.target.value) || 1)
                      }
                      className="w-24"
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor="kitchen-chapter-to" className="text-xs">
                      To
                    </Label>
                    <Input
                      id="kitchen-chapter-to"
                      data-testid="kitchen-chapter-to"
                      type="number"
                      min={1}
                      value={chapterTo}
                      onChange={(e) =>
                        setChapterTo(Number(e.target.value) || 1)
                      }
                      className="w-24"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <p className="flex-1 text-sm text-muted-foreground">
                Pick a Saved novel or add a new one to process chapters x–y.
              </p>
            )}
            {fetchPreview ? (
              <div
                className="flex min-h-40 flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3"
                data-testid="kitchen-fetch-preview"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      Fetched · ch {fetchPreview.chapter}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {fetchPreview.title}
                    </p>
                  </div>
                  <p className="shrink-0 text-xs text-muted-foreground">
                    {fetchPreview.text.split(/\s+/).filter(Boolean).length}{" "}
                    words
                  </p>
                </div>
                <pre className="max-h-56 overflow-y-auto rounded-md bg-background/60 p-2 text-xs leading-relaxed whitespace-pre-wrap text-foreground">
                  {fetchPreview.text}
                </pre>
              </div>
            ) : null}
          </div>
        )}

        {dualLanguage ? (
          <div
            className="flex flex-col gap-3 rounded-lg border border-dashed border-border p-3"
            data-testid="kitchen-secondary-source"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-foreground">
                Second language
              </p>
              {!useGoogleTranslate ? (
                <div
                  className="inline-flex w-fit rounded-lg border border-border bg-muted/40 p-0.5"
                  data-testid="kitchen-secondary-mode"
                  role="group"
                  aria-label="Secondary source mode"
                >
                  {(
                    [
                      ["paste", "Paste"],
                      ["source", "Source"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      data-testid={`kitchen-secondary-mode-${value}`}
                      aria-pressed={secondarySourceMode === value}
                      onClick={() => setSecondarySourceMode(value)}
                      className={cn(
                        "rounded-md px-3 py-1 text-sm transition-colors",
                        secondarySourceMode === value
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <button
              type="button"
              data-testid="kitchen-use-google-translate"
              aria-pressed={useGoogleTranslate}
              onClick={() => setGoogleTranslateEnabled(!useGoogleTranslate)}
              className={cn(
                "inline-flex w-fit items-center gap-2 rounded-md border px-3 py-1.5 text-sm transition-colors",
                useGoogleTranslate
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border text-muted-foreground hover:text-foreground"
              )}
            >
              <span
                className={cn(
                  "size-2 rounded-full",
                  useGoogleTranslate ? "bg-primary" : "bg-muted-foreground/40"
                )}
                aria-hidden
              />
              Use Google Translate
            </button>

            <div
              className="grid gap-1.5"
              data-testid="kitchen-secondary-language"
            >
              <Label
                htmlFor="kitchen-secondary-lang"
                className="text-xs text-muted-foreground"
              >
                Language
              </Label>
              <Select
                value={secondaryLanguageCode}
                onValueChange={(next) => {
                  if (next == null) return
                  const code = String(next)
                  if (code === "__add_lang__") {
                    if (selectedPickSite) {
                      openAddLanguageForSite(selectedPickSite)
                    }
                    return
                  }
                  setSecondaryLanguageCode(code)
                  setTranslatePreview(null)
                }}
              >
                <SelectTrigger
                  id="kitchen-secondary-lang"
                  data-testid="kitchen-secondary-lang-trigger"
                  className="w-full"
                >
                  <SelectValue placeholder="Language…">
                    {secondaryLangOptions.find(
                      (l) => l.code === secondaryLanguageCode
                    )?.label ?? "Language…"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  alignItemWithTrigger={false}
                >
                  {secondaryLangOptions.map((lang) => (
                    <SelectItem key={lang.code} value={lang.code}>
                      {lang.label}
                      {!useGoogleTranslate && lang.origin === "langselector"
                        ? " · translate"
                        : ""}
                    </SelectItem>
                  ))}
                  {!useGoogleTranslate && selectedPickSite ? (
                    <SelectItem value="__add_lang__">+ add new lang</SelectItem>
                  ) : null}
                </SelectContent>
              </Select>
            </div>

            {useGoogleTranslate ? (
              <p
                className="text-sm text-muted-foreground"
                data-testid="kitchen-secondary-google-hint"
              >
                {sourceMode === "source" && selectedPick
                  ? `L2 text is Google-translated from each fetched chapter (${selectedPick.title}).`
                  : "L2 text is Google-translated from the primary paste."}
              </p>
            ) : secondarySourceMode === "paste" ? (
              <textarea
                data-testid="kitchen-secondary-text"
                value={secondaryText}
                onChange={(e) => setSecondaryText(e.target.value)}
                placeholder="Paste the other-language text…"
                className="min-h-32 resize-none rounded-lg border border-border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            ) : (
              <p
                className="text-sm text-muted-foreground"
                data-testid="kitchen-secondary-pick-mirror"
              >
                {isTranslateLanguage(
                  selectedPickSite,
                  secondaryLanguageCode,
                  false
                )
                  ? "L2 fetch uses this source’s #langselector language (scrape + translate)."
                  : "Enable Google Translate, pick a #langselector language on the source, or switch to Paste."}
              </p>
            )}

            {(useGoogleTranslate ||
              isTranslateLanguage(
                selectedPickSite,
                secondaryLanguageCode,
                false
              )) &&
            translatePreview ? (
              <div
                className="flex min-h-40 flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3"
                data-testid="kitchen-translate-preview"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      Translated
                      {translatePreview.chapter > 0
                        ? ` · ch ${translatePreview.chapter}`
                        : ""}{" "}
                      ·{" "}
                      {secondaryLangOptions.find(
                        (l) => l.code === translatePreview.languageCode
                      )?.label ?? translatePreview.languageCode}
                    </p>
                  </div>
                  <p className="shrink-0 text-xs text-muted-foreground">
                    {translatePreview.text.split(/\s+/).filter(Boolean).length}{" "}
                    words
                  </p>
                </div>
                <pre className="max-h-56 overflow-y-auto rounded-md bg-background/60 p-2 text-xs leading-relaxed whitespace-pre-wrap text-foreground">
                  {translatePreview.text}
                </pre>
              </div>
            ) : null}
          </div>
        ) : null}

        {dualSkipPrompt ? (
          <div
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"
            data-testid="kitchen-dual-skip-prompt"
          >
            <p className="text-destructive">{dualSkipPrompt.message}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Continue anyway skips chapter {dualSkipPrompt.chapter}
              {dualSkipPrompt.resumeFrom <= dualSkipPrompt.to
                ? ` and resumes from ${dualSkipPrompt.resumeFrom}`
                : ""}
              .
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                data-testid="kitchen-dual-continue"
                disabled={batching}
                onClick={() => {
                  const { resumeFrom, to } = dualSkipPrompt
                  setDualSkipPrompt(null)
                  setSubmitError(null)
                  if (resumeFrom <= to) {
                    void processDualChapterRange(resumeFrom, to)
                  }
                }}
              >
                Continue anyway
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-testid="kitchen-dual-stop"
                onClick={() => {
                  setDualSkipPrompt(null)
                  setSubmitError("Stopped dual processing.")
                }}
              >
                Stop
              </Button>
            </div>
          </div>
        ) : null}

        {chapterDupPrompt ? (
          <div
            className="rounded-lg border border-border bg-muted/40 p-3 text-sm"
            data-testid="kitchen-chapter-dup-prompt"
          >
            <p className="text-foreground">
              Chapter {chapterDupPrompt.chapter} is already in the queue
              {chapterDupPrompt.existingIds.length > 1
                ? ` (${chapterDupPrompt.existingIds.length} jobs)`
                : ""}
              .
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {chapterDupPrompt.mode === "dual"
                ? "Process as new, or delete the old L1+L2 pair and redo."
                : "Process it as a new job, or delete the old one and redo."}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                data-testid="kitchen-chapter-dup-new"
                disabled={batching}
                onClick={() => void resolveChapterDup("new")}
              >
                Process as new
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-testid="kitchen-chapter-dup-redo"
                disabled={batching}
                onClick={() => void resolveChapterDup("redo")}
              >
                Delete old and redo
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                data-testid="kitchen-chapter-dup-cancel"
                disabled={batching}
                onClick={() => {
                  setChapterDupPrompt(null)
                  setSubmitError("Stopped chapter processing.")
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : null}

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
          <SectionHeading
            testId="kitchen-player-link"
            onClick={openPlayerPreview}
          >
            Player
          </SectionHeading>
          {playingItem ? (
            <KitchenMiniPlayer
              itemId={playingItem.id}
              title={itemTitle(playingItem)}
              voiceName={playingVoiceName}
              src={helperProcessedAudioUrl(playingItem.id)}
              knownDuration={playingItem.durationSeconds}
            />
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
          <SectionHeading href="/processed" testId="kitchen-latest-link">
            Latest
          </SectionHeading>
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
                      {item.chapter != null ? ` · ch ${item.chapter}` : ""}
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

        <div className="flex items-center justify-between gap-2">
          <SectionHeading href="/local/queue" testId="kitchen-queue-link">
            Queue{queuePaused ? " · paused" : ""}
          </SectionHeading>
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="kitchen-queue-pause"
            disabled={state !== "connected"}
            onClick={() =>
              void (queuePaused ? resumeHelperJobs() : pauseHelperJobs()).then(
                (r) => {
                  if (r.ok) {
                    setJobs((prev) => {
                      const next = mergeJobsPreservingPending(
                        prev,
                        r.snapshot.jobs
                      )
                      jobsRef.current = next
                      return next
                    })
                    setQueuePaused(r.snapshot.paused)
                  }
                }
              )
            }
          >
            {queuePaused ? "Resume" : "Pause"}
          </Button>
        </div>
        <div className="min-h-32 flex-1 space-y-3 overflow-y-auto">
          {activeJobs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active jobs.</p>
          ) : (
            jobsByVoice.map((group) => {
              const voiceName =
                voices.find((v) => v.id === group.voiceId)?.name ?? "Voice"
              return (
                <div
                  key={group.voiceId}
                  className="space-y-2"
                  data-testid={`kitchen-queue-voice-${group.voiceId}`}
                >
                  <p className="text-xs font-medium text-muted-foreground">
                    Queue · {voiceName}
                  </p>
                  {group.jobs.map((job) => {
                    const label = (job.phase ?? job.status).replaceAll(
                      "_",
                      " "
                    )
                    const showPhaseProgress =
                      job.status === "running" ||
                      job.phase === "translating" ||
                      job.phase === "synthesizing"
                    const fill = showPhaseProgress
                      ? Math.round(
                          Math.max(0, Math.min(1, job.progress)) * 100
                        )
                      : 0
                    const localPending = isLocalPendingJob(job)
                    return (
                      <div
                        key={job.id}
                        data-testid={`kitchen-job-${job.id}`}
                        className="relative overflow-hidden rounded-lg border border-border text-sm"
                      >
                        {showPhaseProgress ? (
                          <div
                            aria-hidden
                            className="pointer-events-none absolute inset-y-0 left-0 bg-primary/20 transition-[width] duration-500 ease-out"
                            style={{ width: `${fill}%` }}
                            data-testid={`kitchen-job-progress-${job.id}`}
                          />
                        ) : null}
                        <div className="relative p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium capitalize">
                              {label}
                              {job.chapter != null
                                ? ` · ch ${job.chapter}`
                                : ""}
                              {showPhaseProgress
                                ? ` · ${fill}%`
                                : ""}
                            </span>
                            <div className="flex flex-wrap items-center gap-1">
                              {!localPending &&
                              (job.status === "waiting" ||
                                job.status === "running") ? (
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
                              {job.status === "failed" ||
                                job.status === "cancelled" ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  data-testid={`kitchen-retry-${job.id}`}
                                  onClick={() =>
                                    void retryHelperJob(job.id).then((r) => {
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
                                  Retry
                                </Button>
                              ) : null}
                              {!localPending ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  data-testid={`kitchen-remove-${job.id}`}
                                  onClick={() =>
                                    void removeHelperJob(job.id).then((r) => {
                                      if (r.ok) {
                                        setJobs((prev) =>
                                          prev.filter((j) => j.id !== r.jobId)
                                        )
                                      }
                                    })
                                  }
                                >
                                  Remove
                                </Button>
                              ) : null}
                            </div>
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
                            <p className="mt-1 text-xs text-destructive">
                              {job.error}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })
          )}
        </div>
      </section>
    </div>
  )
}
