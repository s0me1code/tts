"use client"

import * as React from "react"
import { usePathname } from "next/navigation"

import { useSetInsetAside } from "@/components/inset-aside"
import { ProcessedReader } from "@/components/processed/reader"
import {
  fetchProcessedItem,
  fetchProcessedTimeline,
  helperProcessedAudioUrl,
  type HelperProcessedItem,
} from "@/lib/helper"
import { parseTimeline, sideAt, type Timeline } from "@/lib/timeline"

export type PlayerQueueItem = {
  id: string
  title: string
}

export type PlayerShell = "aside" | "page" | "background" | "none"

type ProcessedPlayerContextValue = {
  item: HelperProcessedItem | null
  title: string
  timeline: Timeline | null
  queue: PlayerQueueItem[]
  shell: PlayerShell
  chromeCollapsed: boolean
  playbackRate: number
  /** Applied while a dual-language secondary side is speaking. */
  secondaryPlaybackRate: number
  playing: boolean
  currentTime: number
  duration: number
  audioRef: React.MutableRefObject<HTMLAudioElement | null>
  openItem: (
    item: HelperProcessedItem,
    title: string,
    queue?: PlayerQueueItem[]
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

export function PinnedPlayerProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const setAside = useSetInsetAside()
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
  const timelineRef = React.useRef<Timeline | null>(null)
  const playbackRateRef = React.useRef(playbackRate)
  const secondaryPlaybackRateRef = React.useRef(secondaryPlaybackRate)
  timelineRef.current = timeline
  playbackRateRef.current = playbackRate
  secondaryPlaybackRateRef.current = secondaryPlaybackRate
  const [currentTime, setCurrentTime] = React.useState(0)
  const [duration, setDuration] = React.useState(0)
  const audioRef = React.useRef<HTMLAudioElement | null>(null)
  const itemIdRef = React.useRef<string | null>(null)
  const itemRef = React.useRef<HelperProcessedItem | null>(null)
  const pendingDetailRef = React.useRef(false)
  itemIdRef.current = item?.id ?? null
  itemRef.current = item

  const close = React.useCallback(() => {
    pendingDetailRef.current = false
    setItem(null)
    setTitle("")
    setTimeline(null)
    setQueue([])
    setShell("none")
    setChromeCollapsed(false)
    setPlaying(false)
    setCurrentTime(0)
    setDuration(0)
    const el = audioRef.current
    if (el) {
      el.pause()
      el.removeAttribute("src")
      el.load()
    }
    setAside(null)
  }, [setAside])

  const openItem = React.useCallback(
    (
      next: HelperProcessedItem,
      nextTitle: string,
      nextQueue: PlayerQueueItem[] = []
    ) => {
      const same = itemIdRef.current === next.id
      pendingDetailRef.current = false
      setItem(next)
      setTitle(nextTitle)
      setQueue(nextQueue)
      setShell("aside")
      if (!same) {
        setTimeline(null)
        setCurrentTime(0)
        void fetchProcessedTimeline(next.id).then((raw) => {
          setTimeline(parseTimeline(raw))
        })
      }
    },
    []
  )

  const enterDetail = React.useCallback(() => {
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
      pendingDetailRef.current = false
      setShell("page")
      setAside(null)
      // Same run already loaded (e.g. from aside) — keep audio progress.
      if (itemIdRef.current === runId && itemRef.current) {
        return itemRef.current
      }
      const loaded = await fetchProcessedItem(runId)
      if (!loaded) return null
      setItem(loaded)
      setTitle(titleFor(loaded))
      setQueue([])
      setTimeline(null)
      setCurrentTime(0)
      void fetchProcessedTimeline(loaded.id).then((raw) => {
        setTimeline(parseTimeline(raw))
      })
      return loaded
    },
    [setAside]
  )

  const playNext = React.useCallback(() => {
    if (!item || queue.length === 0) return
    const index = queue.findIndex((entry) => entry.id === item.id)
    const next = queue[index + 1]
    if (!next) return
    void fetchProcessedItem(next.id).then((loaded) => {
      if (loaded) openItem(loaded, next.title, queue)
    })
  }, [item, openItem, queue])

  const togglePlay = React.useCallback(() => {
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
    const el = audioRef.current
    if (!el) return
    el.currentTime = time
    setCurrentTime(time)
  }, [])

  const setPlaybackRate = React.useCallback((rate: number) => {
    setPlaybackRateState(rate)
    const el = audioRef.current
    const tl = timelineRef.current
    if (!el) return
    const side = tl ? sideAt(tl, el.currentTime) : undefined
    if (side !== "secondary") el.playbackRate = rate
  }, [])

  const setSecondaryPlaybackRate = React.useCallback((rate: number) => {
    setSecondaryPlaybackRateState(rate)
    const el = audioRef.current
    const tl = timelineRef.current
    if (!el) return
    if (tl && sideAt(tl, el.currentTime) === "secondary") {
      el.playbackRate = rate
    }
  }, [])

  function applyRateForTime(time: number) {
    const el = audioRef.current
    const tl = timelineRef.current
    if (!el) return
    const side = tl ? sideAt(tl, time) : undefined
    const next =
      side === "secondary"
        ? secondaryPlaybackRateRef.current
        : playbackRateRef.current
    if (el.playbackRate !== next) el.playbackRate = next
  }

  // Keep a single audio element alive across aside ↔ detail.
  React.useEffect(() => {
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
    applyRateForTime(el.currentTime || 0)
  }, [item, playbackRate, secondaryPlaybackRate])

  // Claim inset aside only in aside shell. Do not wipe it otherwise —
  // create-playlist (and similar) may own the aside while audio continues.
  React.useEffect(() => {
    if (shell !== "aside" || !item) return
    setAside(<ProcessedReader layout="aside" />, { width: "reader" })
    return () => setAside(null)
  }, [shell, item, title, timeline, chromeCollapsed, setAside])

  // Leave detail → stop (no pin). Skip while navigating to detail from aside.
  React.useEffect(() => {
    if (shell !== "page" || !item) return
    if (pathname === `/processed/${item.id}`) {
      pendingDetailRef.current = false
      return
    }
    if (pendingDetailRef.current) return
    close()
  }, [pathname, shell, item, close])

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
      currentTime,
      duration,
      audioRef,
      openItem,
      enterDetail,
      releaseAside,
      restoreAside,
      ensureDetailItem,
      setChromeCollapsed,
      setPlaybackRate,
      setSecondaryPlaybackRate,
      togglePlay,
      seek,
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
      currentTime,
      duration,
      openItem,
      enterDetail,
      releaseAside,
      restoreAside,
      ensureDetailItem,
      setPlaybackRate,
      setSecondaryPlaybackRate,
      togglePlay,
      seek,
      close,
      playNext,
    ]
  )

  return (
    <ProcessedPlayerContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        className="hidden"
        preload="metadata"
        data-testid="reader-audio"
        onTimeUpdate={(event) => {
          const time = event.currentTarget.currentTime
          setCurrentTime(time)
          applyRateForTime(time)
        }}
        onLoadedMetadata={(event) =>
          setDuration(
            event.currentTarget.duration || item?.durationSeconds || 0
          )
        }
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false)
          playNext()
        }}
      />
    </ProcessedPlayerContext.Provider>
  )
}
