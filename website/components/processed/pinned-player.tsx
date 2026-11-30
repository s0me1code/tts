"use client"

import * as React from "react"
import { usePathname } from "next/navigation"

import { useSetInsetAside } from "@/components/inset-aside"
import { useShellActivity } from "@/components/shell-activity/shell-activity"
import { ProcessedReader } from "@/components/processed/reader"
import {
  fetchProcessedItem,
  fetchProcessedTimeline,
  helperProcessedAudioUrl,
  type HelperProcessedItem,
} from "@/lib/helper"
import {
  advanceSegment,
  buildDualSegments,
  partIndexAtChar,
  partsForDual,
  seekToPartSide,
  segmentFinished,
  segmentIndexAtLocalTime,
  type DualSegment,
  type DualSide,
} from "@/lib/dual-playback"
import { parseTimeline, type Timeline } from "@/lib/timeline"

export type PlayerQueueItem = {
  id: string
  title: string
}

export type PlayerShell = "aside" | "page" | "background" | "none"

export type DualPairSession = {
  primary: HelperProcessedItem
  secondary: HelperProcessedItem
  primaryTitle: string
  secondaryTitle: string
}

type ProcessedPlayerContextValue = {
  item: HelperProcessedItem | null
  title: string
  timeline: Timeline | null
  queue: PlayerQueueItem[]
  shell: PlayerShell
  chromeCollapsed: boolean
  playbackRate: number
  secondaryPlaybackRate: number
  playing: boolean
  /** Mono seek-bar time, or active-side local time when dual. */
  currentTime: number
  /** Active-side audio clock (for word highlight in dual columns). */
  localCurrentTime: number
  duration: number
  /** Per-side clocks for dual (each language keeps its own progress). */
  primaryLocalTime: number
  secondaryLocalTime: number
  primaryDuration: number
  secondaryDuration: number
  audioRef: React.MutableRefObject<HTMLAudioElement | null>
  dualPair: DualPairSession | null
  primaryTimeline: Timeline | null
  secondaryTimeline: Timeline | null
  activeSide: DualSide | null
  activePart: number
  openItem: (
    item: HelperProcessedItem,
    title: string,
    queue?: PlayerQueueItem[]
  ) => void
  openDualPair: (
    primary: HelperProcessedItem,
    secondary: HelperProcessedItem,
    titles: { primary: string; secondary: string }
  ) => void
  /** Close aside and keep the same audio for the detail page. */
  enterDetail: () => void
  /** Yield inset aside (keep audio) so another panel can use it. */
  releaseAside: () => void
  /** Restore reader aside after releaseAside, if still in background. */
  restoreAside: () => void
  /** Ensure this run is loaded and shown as the page shell (direct URL or refresh). */
  ensureDetailItem: (
    runId: string,
    titleFor: (item: HelperProcessedItem) => string
  ) => Promise<HelperProcessedItem | null>
  setChromeCollapsed: (collapsed: boolean) => void
  setPlaybackRate: (rate: number) => void
  setSecondaryPlaybackRate: (rate: number) => void
  togglePlay: () => void
  seek: (time: number) => void
  /** Seek within one language's own audio file. */
  seekSide: (side: DualSide, time: number) => void
  seekDual: (input: {
    side: DualSide
    markIndex?: number
    part?: number
  }) => void
  close: () => void
  playNext: () => void
}

const ProcessedPlayerContext =
  React.createContext<ProcessedPlayerContextValue | null>(null)

/** @deprecated Prefer useProcessedPlayer — kept for existing call sites. */
export function usePinnedPlayer() {
  return useProcessedPlayer()
}

export function useProcessedPlayer() {
  const ctx = React.useContext(ProcessedPlayerContext)
  if (!ctx) {
    throw new Error(
      "useProcessedPlayer must be used within PinnedPlayerProvider"
    )
  }
  return ctx
}

function stopAudio(el: HTMLAudioElement | null) {
  if (!el) return
  el.pause()
  el.removeAttribute("src")
  el.load()
}

export function PinnedPlayerProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const setAside = useSetInsetAside()
  const shellActivity = useShellActivity()
  const pathname = usePathname()
  const [item, setItem] = React.useState<HelperProcessedItem | null>(null)
  const [title, setTitle] = React.useState("")
  const [timeline, setTimeline] = React.useState<Timeline | null>(null)
  const [queue, setQueue] = React.useState<PlayerQueueItem[]>([])
  const [shell, setShell] = React.useState<PlayerShell>("none")
  const [chromeCollapsed, setChromeCollapsed] = React.useState(false)
  const [playbackRate, setPlaybackRateState] = React.useState(1)
  const [secondaryPlaybackRate, setSecondaryPlaybackRateState] =
    React.useState(1)
  const [playing, setPlaying] = React.useState(false)
  const [localCurrentTime, setLocalCurrentTime] = React.useState(0)
  const [duration, setDuration] = React.useState(0)
  const [primaryLocalTime, setPrimaryLocalTime] = React.useState(0)
  const [secondaryLocalTime, setSecondaryLocalTime] = React.useState(0)
  const [primaryDuration, setPrimaryDuration] = React.useState(0)
  const [secondaryDuration, setSecondaryDuration] = React.useState(0)

  const [dualPair, setDualPair] = React.useState<DualPairSession | null>(null)
  const [primaryTimeline, setPrimaryTimeline] =
    React.useState<Timeline | null>(null)
  const [secondaryTimeline, setSecondaryTimeline] =
    React.useState<Timeline | null>(null)
  const [segments, setSegments] = React.useState<DualSegment[]>([])
  const [segmentIndex, setSegmentIndex] = React.useState(0)

  const audioRef = React.useRef<HTMLAudioElement | null>(null)
  const primaryAudioRef = React.useRef<HTMLAudioElement | null>(null)
  const secondaryAudioRef = React.useRef<HTMLAudioElement | null>(null)
  const itemIdRef = React.useRef<string | null>(null)
  const itemRef = React.useRef<HelperProcessedItem | null>(null)
  const pendingDetailRef = React.useRef(false)
  const dualPairRef = React.useRef<DualPairSession | null>(null)
  const segmentsRef = React.useRef<DualSegment[]>([])
  const segmentIndexRef = React.useRef(0)
  const primaryTimelineRef = React.useRef<Timeline | null>(null)
  const secondaryTimelineRef = React.useRef<Timeline | null>(null)
  const playbackRateRef = React.useRef(playbackRate)
  const secondaryPlaybackRateRef = React.useRef(secondaryPlaybackRate)
  const advancingRef = React.useRef(false)

  itemIdRef.current = item?.id ?? null
  itemRef.current = item
  dualPairRef.current = dualPair
  segmentsRef.current = segments
  segmentIndexRef.current = segmentIndex
  primaryTimelineRef.current = primaryTimeline
  secondaryTimelineRef.current = secondaryTimeline
  playbackRateRef.current = playbackRate
  secondaryPlaybackRateRef.current = secondaryPlaybackRate

  const activeSegment = segments[segmentIndex] ?? null
  const activeSide: DualSide | null = dualPair
    ? (activeSegment?.side ?? "primary")
    : null
  const activePart = activeSegment?.part ?? -1

  const clearDualState = React.useCallback(() => {
    setDualPair(null)
    setPrimaryTimeline(null)
    setSecondaryTimeline(null)
    setSegments([])
    setSegmentIndex(0)
    stopAudio(primaryAudioRef.current)
    stopAudio(secondaryAudioRef.current)
  }, [])

  const close = React.useCallback(() => {
    pendingDetailRef.current = false
    setItem(null)
    setTitle("")
    setTimeline(null)
    setQueue([])
    setShell("none")
    setChromeCollapsed(false)
    setPlaying(false)
    setLocalCurrentTime(0)
    setDuration(0)
    setPrimaryLocalTime(0)
    setSecondaryLocalTime(0)
    setPrimaryDuration(0)
    setSecondaryDuration(0)
    clearDualState()
    stopAudio(audioRef.current)
    setAside(null)
  }, [clearDualState, setAside])

  const openItem = React.useCallback(
    (
      next: HelperProcessedItem,
      nextTitle: string,
      nextQueue: PlayerQueueItem[] = []
    ) => {
      const same = itemIdRef.current === next.id && !dualPairRef.current
      pendingDetailRef.current = false
      clearDualState()
      setItem(next)
      setTitle(nextTitle)
      setQueue(nextQueue)
      setShell("aside")
      if (!same) {
        setTimeline(null)
        setLocalCurrentTime(0)
        void fetchProcessedTimeline(next.id).then((raw) => {
          setTimeline(parseTimeline(raw))
        })
      }
    },
    [clearDualState]
  )

  const playDualSegment = React.useCallback(
    (nextIndex: number, autoplay: boolean, seekTo?: number) => {
      const list = segmentsRef.current
      const segment = list[nextIndex]
      const pair = dualPairRef.current
      if (!segment || !pair) return

      const primaryEl = primaryAudioRef.current
      const secondaryEl = secondaryAudioRef.current
      if (!primaryEl || !secondaryEl) return

      const activeEl =
        segment.side === "primary" ? primaryEl : secondaryEl
      const idleEl = segment.side === "primary" ? secondaryEl : primaryEl
      idleEl.pause()

      const targetTime =
        seekTo != null
          ? Math.min(Math.max(seekTo, segment.start), segment.end)
          : segment.start

      setSegmentIndex(nextIndex)
      segmentIndexRef.current = nextIndex
      setItem(segment.side === "primary" ? pair.primary : pair.secondary)
      setTitle(
        segment.side === "primary" ? pair.primaryTitle : pair.secondaryTitle
      )
      setTimeline(
        segment.side === "primary"
          ? primaryTimelineRef.current
          : secondaryTimelineRef.current
      )
      setLocalCurrentTime(targetTime)
      if (segment.side === "primary") setPrimaryLocalTime(targetTime)
      else setSecondaryLocalTime(targetTime)

      const rate =
        segment.side === "primary"
          ? playbackRateRef.current
          : secondaryPlaybackRateRef.current

      const startPlayback = () => {
        try {
          activeEl.currentTime = targetTime
        } catch {
          // Some browsers throw if not seekable yet; retry on canplay.
        }
        activeEl.playbackRate = rate
        if (!autoplay) {
          activeEl.pause()
          setPlaying(false)
          return
        }
        void activeEl
          .play()
          .then(() => setPlaying(true))
          .catch(() => setPlaying(false))
      }

      if (activeEl.readyState >= 2) {
        startPlayback()
      } else {
        const onReady = () => {
          activeEl.removeEventListener("canplay", onReady)
          if (segmentIndexRef.current === nextIndex) startPlayback()
        }
        activeEl.addEventListener("canplay", onReady)
        window.setTimeout(() => {
          activeEl.removeEventListener("canplay", onReady)
          if (segmentIndexRef.current === nextIndex) startPlayback()
        }, 1500)
      }
    },
    []
  )

  const openDualPair = React.useCallback(
    (
      primary: HelperProcessedItem,
      secondary: HelperProcessedItem,
      titles: { primary: string; secondary: string }
    ) => {
      // Hold close-on-leave until browse navigates to the detail URL.
      pendingDetailRef.current = true
      stopAudio(audioRef.current)
      setQueue([])
      setTimeline(null)
      setLocalCurrentTime(0)
      setDuration(0)
      setPrimaryLocalTime(0)
      setSecondaryLocalTime(0)
      setPrimaryDuration(primary.durationSeconds ?? 0)
      setSecondaryDuration(secondary.durationSeconds ?? 0)
      setPlaying(false)
      setSegmentIndex(0)
      setSegments([])
      setPrimaryTimeline(null)
      setSecondaryTimeline(null)

      const session: DualPairSession = {
        primary,
        secondary,
        primaryTitle: titles.primary,
        secondaryTitle: titles.secondary,
      }
      setDualPair(session)
      setItem(primary)
      setTitle(titles.primary)
      setShell("page")
      setAside(null)

      const primaryEl = primaryAudioRef.current
      const secondaryEl = secondaryAudioRef.current
      if (primaryEl) {
        primaryEl.src = helperProcessedAudioUrl(primary.id)
        primaryEl.load()
      }
      if (secondaryEl) {
        secondaryEl.src = helperProcessedAudioUrl(secondary.id)
        secondaryEl.load()
      }

      void Promise.all([
        fetchProcessedTimeline(primary.id),
        fetchProcessedTimeline(secondary.id),
      ]).then(([primaryRaw, secondaryRaw]) => {
        if (dualPairRef.current?.primary.id !== primary.id) return
        const nextPrimary = parseTimeline(primaryRaw)
        const nextSecondary = parseTimeline(secondaryRaw)
        primaryTimelineRef.current = nextPrimary
        secondaryTimelineRef.current = nextSecondary
        setPrimaryTimeline(nextPrimary)
        setSecondaryTimeline(nextSecondary)
        setTimeline(nextPrimary)

        const primaryParts = partsForDual(
          primary.text,
          nextPrimary,
          primary.durationSeconds ?? 0
        )
        const secondaryParts = partsForDual(
          secondary.text,
          nextSecondary,
          secondary.durationSeconds ?? 0
        )
        const nextSegments = buildDualSegments(primaryParts, secondaryParts)
        setSegments(nextSegments)
        segmentsRef.current = nextSegments
        setSegmentIndex(0)
        segmentIndexRef.current = 0

        // Kick off first segment after sources can play.
        requestAnimationFrame(() => {
          playDualSegment(0, true)
        })
      })
    },
    [playDualSegment, setAside]
  )

  const enterDetail = React.useCallback(() => {
    if (dualPairRef.current) return
    pendingDetailRef.current = true
    setShell("page")
    setAside(null)
  }, [setAside])

  const releaseAside = React.useCallback(() => {
    setShell((prev) => (prev === "aside" ? "background" : prev))
  }, [])

  const restoreAside = React.useCallback(() => {
    setShell((prev) => (prev === "background" ? "aside" : prev))
  }, [])

  const ensureDetailItem = React.useCallback(
    async (
      runId: string,
      titleFor: (item: HelperProcessedItem) => string
    ): Promise<HelperProcessedItem | null> => {
      const dual = dualPairRef.current
      // Dual-reader navigates to primary id — do not wipe the pair session.
      if (
        dual &&
        (dual.primary.id === runId || dual.secondary.id === runId)
      ) {
        pendingDetailRef.current = false
        setShell("page")
        setAside(null)
        return dual.primary.id === runId ? dual.primary : dual.secondary
      }
      pendingDetailRef.current = false
      clearDualState()
      setShell("page")
      setAside(null)
      if (itemIdRef.current === runId && itemRef.current) {
        return itemRef.current
      }
      const loaded = await fetchProcessedItem(runId)
      if (!loaded) return null
      setItem(loaded)
      setTitle(titleFor(loaded))
      setQueue([])
      setTimeline(null)
      setLocalCurrentTime(0)
      void fetchProcessedTimeline(loaded.id).then((raw) => {
        setTimeline(parseTimeline(raw))
      })
      return loaded
    },
    [clearDualState, setAside]
  )

  const playNext = React.useCallback(() => {
    if (dualPairRef.current) return
    if (!item || queue.length === 0) return
    const index = queue.findIndex((entry) => entry.id === item.id)
    const next = queue[index + 1]
    if (!next) return
    void fetchProcessedItem(next.id).then((loaded) => {
      if (loaded) openItem(loaded, next.title, queue)
    })
  }, [item, openItem, queue])

  const advanceDual = React.useCallback(() => {
    if (advancingRef.current) return
    const next = advanceSegment(segmentsRef.current, segmentIndexRef.current)
    if (next == null) {
      setPlaying(false)
      return
    }
    advancingRef.current = true
    playDualSegment(next, true)
    requestAnimationFrame(() => {
      advancingRef.current = false
    })
  }, [playDualSegment])

  const togglePlay = React.useCallback(() => {
    if (dualPairRef.current) {
      const segment = segmentsRef.current[segmentIndexRef.current]
      if (!segment) return
      const el =
        segment.side === "primary"
          ? primaryAudioRef.current
          : secondaryAudioRef.current
      if (!el) return
      if (el.paused) {
        void el.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
      } else {
        el.pause()
        setPlaying(false)
      }
      return
    }
    const el = audioRef.current
    if (!el) return
    if (el.paused) {
      void el.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
    } else {
      el.pause()
      setPlaying(false)
    }
  }, [])

  const seek = React.useCallback((time: number) => {
    if (dualPairRef.current) return
    const el = audioRef.current
    if (!el) return
    el.currentTime = time
    setLocalCurrentTime(time)
  }, [])

  const seekSide = React.useCallback(
    (side: DualSide, time: number) => {
      const list = segmentsRef.current
      if (!dualPairRef.current || list.length === 0) return
      const index = segmentIndexAtLocalTime(list, side, time)
      playDualSegment(index, true, time)
    },
    [playDualSegment]
  )

  const seekDual = React.useCallback(
    (input: { side: DualSide; markIndex?: number; part?: number }) => {
      const pair = dualPairRef.current
      const list = segmentsRef.current
      if (!pair || list.length === 0) return

      const tl =
        input.side === "primary"
          ? primaryTimelineRef.current
          : secondaryTimelineRef.current
      const text =
        input.side === "primary" ? pair.primary.text : pair.secondary.text

      let part = input.part
      let localTime: number | undefined

      if (input.markIndex != null && tl) {
        const mark = tl.marks[input.markIndex]
        if (mark) {
          // Mono timelines keep mark.part === 0; derive paragraph from chars.
          const char =
            mark.charStart != null
              ? mark.charStart
              : mark.charEnd != null
                ? mark.charEnd
                : 0
          part = partIndexAtChar(text, char)
          localTime = mark.start
        }
      }
      if (part == null) return

      const index = seekToPartSide(list, part, input.side)
      playDualSegment(index, true, localTime)
    },
    [playDualSegment]
  )

  const setPlaybackRate = React.useCallback((rate: number) => {
    setPlaybackRateState(rate)
    const segment = segmentsRef.current[segmentIndexRef.current]
    if (dualPairRef.current && segment?.side === "primary") {
      const el = primaryAudioRef.current
      if (el) el.playbackRate = rate
      return
    }
    if (!dualPairRef.current) {
      const el = audioRef.current
      if (el) el.playbackRate = rate
    }
  }, [])

  const setSecondaryPlaybackRate = React.useCallback((rate: number) => {
    setSecondaryPlaybackRateState(rate)
    const segment = segmentsRef.current[segmentIndexRef.current]
    if (dualPairRef.current && segment?.side === "secondary") {
      const el = secondaryAudioRef.current
      if (el) el.playbackRate = rate
    }
  }, [])

  // Mono audio: keep a single element alive across aside ↔ detail.
  React.useEffect(() => {
    if (dualPair) return
    const el = audioRef.current
    if (!el || !item) return
    const nextSrc = helperProcessedAudioUrl(item.id)
    const absolute = new URL(nextSrc, window.location.href).href
    const changed = el.src !== absolute
    if (changed) {
      el.src = nextSrc
      el.load()
      void el.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
    }
    el.playbackRate = playbackRateRef.current
  }, [item, playbackRate, dualPair])

  // Claim inset aside only in aside shell.
  React.useEffect(() => {
    if (shell !== "aside" || !item) return
    setAside(<ProcessedReader layout="aside" />, { width: "reader" })
    return () => setAside(null)
  }, [
    shell,
    item,
    title,
    timeline,
    chromeCollapsed,
    dualPair,
    primaryTimeline,
    secondaryTimeline,
    activeSide,
    activePart,
    setAside,
  ])

  // Leave detail → stop (no pin). Dual stays open while on either pair run URL.
  React.useEffect(() => {
    if (shell !== "page" || !item) return
    if (dualPair) {
      const onDualDetail =
        pathname === `/processed/${dualPair.primary.id}` ||
        pathname === `/processed/${dualPair.secondary.id}`
      if (onDualDetail) {
        pendingDetailRef.current = false
        return
      }
      if (pendingDetailRef.current) return
      close()
      return
    }
    if (pathname === `/processed/${item.id}`) {
      pendingDetailRef.current = false
      return
    }
    if (pendingDetailRef.current) return
    close()
  }, [pathname, shell, item, dualPair, close])

  // Mirror processed playback into the shared sidebar dock.
  // Skip while a voice-sample owns the slot so timeupdates do not steal it back.
  const publishedAudioIdRef = React.useRef<string | null>(null)
  React.useEffect(() => {
    if (!item || shell === "none") {
      if (publishedAudioIdRef.current) {
        shellActivity.clearNowPlaying(publishedAudioIdRef.current)
        publishedAudioIdRef.current = null
      }
      return
    }
    const occupied = shellActivity.nowPlaying
    if (
      occupied &&
      occupied.id.startsWith("sample-audio:") &&
      occupied.playing
    ) {
      return
    }
    const id = `processed:${item.id}`
    publishedAudioIdRef.current = id
    const progress =
      duration > 0
        ? Math.max(0, Math.min(1, localCurrentTime / duration))
        : undefined
    shellActivity.setNowPlaying({
      id,
      title,
      subtitle: dualPair ? "Dual reader" : "Processed audio",
      playing,
      progress,
      onTogglePlay: togglePlay,
      onStop: close,
    })
  }, [
    item,
    shell,
    title,
    playing,
    localCurrentTime,
    duration,
    dualPair,
    togglePlay,
    close,
    shellActivity,
  ])

  React.useEffect(() => {
    return () => {
      if (publishedAudioIdRef.current) {
        shellActivity.clearNowPlaying(publishedAudioIdRef.current)
        publishedAudioIdRef.current = null
      }
    }
  }, [shellActivity])

  const value = React.useMemo<ProcessedPlayerContextValue>(
    () => ({
      item,
      title,
      timeline,
      queue,
      shell,
      chromeCollapsed,
      playbackRate,
      secondaryPlaybackRate,
      playing,
      currentTime: localCurrentTime,
      localCurrentTime,
      duration,
      primaryLocalTime,
      secondaryLocalTime,
      primaryDuration,
      secondaryDuration,
      audioRef,
      dualPair,
      primaryTimeline,
      secondaryTimeline,
      activeSide,
      activePart,
      openItem,
      openDualPair,
      enterDetail,
      releaseAside,
      restoreAside,
      ensureDetailItem,
      setChromeCollapsed,
      setPlaybackRate,
      setSecondaryPlaybackRate,
      togglePlay,
      seek,
      seekSide,
      seekDual,
      close,
      playNext,
    }),
    [
      item,
      title,
      timeline,
      queue,
      shell,
      chromeCollapsed,
      playbackRate,
      secondaryPlaybackRate,
      playing,
      localCurrentTime,
      duration,
      primaryLocalTime,
      secondaryLocalTime,
      primaryDuration,
      secondaryDuration,
      dualPair,
      primaryTimeline,
      secondaryTimeline,
      activeSide,
      activePart,
      openItem,
      openDualPair,
      enterDetail,
      releaseAside,
      restoreAside,
      ensureDetailItem,
      setPlaybackRate,
      setSecondaryPlaybackRate,
      togglePlay,
      seek,
      seekSide,
      seekDual,
      close,
      playNext,
    ]
  )

  function onDualTimeUpdate(side: DualSide, localTime: number) {
    const segment = segmentsRef.current[segmentIndexRef.current]
    if (!segment || segment.side !== side) return
    setLocalCurrentTime(localTime)
    if (side === "primary") setPrimaryLocalTime(localTime)
    else setSecondaryLocalTime(localTime)
    if (segmentFinished(segment, localTime)) {
      // Hard-stop this side so the next paragraph of the same file cannot leak.
      const el =
        side === "primary" ? primaryAudioRef.current : secondaryAudioRef.current
      el?.pause()
      advanceDual()
    }
  }

  return (
    <ProcessedPlayerContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        className="hidden"
        preload="metadata"
        data-testid="reader-audio"
        onTimeUpdate={(event) => {
          if (dualPairRef.current) return
          setLocalCurrentTime(event.currentTarget.currentTime)
        }}
        onLoadedMetadata={(event) => {
          if (dualPairRef.current) return
          setDuration(
            event.currentTarget.duration || item?.durationSeconds || 0
          )
        }}
        onPlay={() => {
          if (!dualPairRef.current) setPlaying(true)
        }}
        onPause={() => {
          if (!dualPairRef.current) setPlaying(false)
        }}
        onEnded={() => {
          if (dualPairRef.current) return
          setPlaying(false)
          playNext()
        }}
      />
      <audio
        ref={primaryAudioRef}
        className="hidden"
        preload="auto"
        data-testid="reader-audio-primary"
        onLoadedMetadata={(event) => {
          setPrimaryDuration(
            event.currentTarget.duration ||
              dualPairRef.current?.primary.durationSeconds ||
              0
          )
        }}
        onTimeUpdate={(event) =>
          onDualTimeUpdate("primary", event.currentTarget.currentTime)
        }
        onEnded={() => {
          const segment = segmentsRef.current[segmentIndexRef.current]
          if (segment?.side === "primary") advanceDual()
        }}
      />
      <audio
        ref={secondaryAudioRef}
        className="hidden"
        preload="auto"
        data-testid="reader-audio-secondary"
        onLoadedMetadata={(event) => {
          setSecondaryDuration(
            event.currentTarget.duration ||
              dualPairRef.current?.secondary.durationSeconds ||
              0
          )
        }}
        onTimeUpdate={(event) =>
          onDualTimeUpdate("secondary", event.currentTarget.currentTime)
        }
        onEnded={() => {
          const segment = segmentsRef.current[segmentIndexRef.current]
          if (segment?.side === "secondary") advanceDual()
        }}
      />
    </ProcessedPlayerContext.Provider>
  )
}
