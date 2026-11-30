"use client"

import * as React from "react"

export type ShellDownload = {
  id: string
  label: string
  detail?: string
  /** 0–1 when known; omit for indeterminate. */
  progress?: number
  status: "active" | "error" | "done"
  error?: string
}

export type ShellNowPlaying = {
  id: string
  title: string
  subtitle?: string
  playing: boolean
  /** 0–1 seek position when known. */
  progress?: number
  onTogglePlay?: () => void
  onStop?: () => void
}

type ShellActivityContextValue = {
  downloads: ShellDownload[]
  nowPlaying: ShellNowPlaying | null
  startDownload: (
    id: string,
    label: string,
    detail?: string
  ) => void
  updateDownload: (
    id: string,
    patch: Partial<Omit<ShellDownload, "id">>
  ) => void
  finishDownload: (id: string) => void
  failDownload: (id: string, error: string) => void
  /** Remove a download row immediately (no done flash). */
  dismissDownload: (id: string) => void
  /** Claim or refresh the dock audio slot (last claim wins). */
  setNowPlaying: (session: ShellNowPlaying | null) => void
  /** Drop the dock audio slot only if `id` still owns it (or any if omitted). */
  clearNowPlaying: (id?: string) => void
}

const ShellActivityContext =
  React.createContext<ShellActivityContextValue | null>(null)

const DONE_HIDE_MS = 2400

export function ShellActivityProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [downloads, setDownloads] = React.useState<ShellDownload[]>([])
  const [nowPlaying, setNowPlayingState] =
    React.useState<ShellNowPlaying | null>(null)
  const hideTimers = React.useRef<Map<string, number>>(new Map())

  const clearHideTimer = React.useCallback((id: string) => {
    const existing = hideTimers.current.get(id)
    if (existing != null) {
      window.clearTimeout(existing)
      hideTimers.current.delete(id)
    }
  }, [])

  React.useEffect(() => {
    const timers = hideTimers.current
    return () => {
      for (const handle of timers.values()) window.clearTimeout(handle)
      timers.clear()
    }
  }, [])

  const startDownload = React.useCallback(
    (id: string, label: string, detail?: string) => {
      clearHideTimer(id)
      setDownloads((prev) => {
        const next: ShellDownload = {
          id,
          label,
          detail,
          status: "active",
        }
        const index = prev.findIndex((row) => row.id === id)
        if (index < 0) return [...prev, next]
        const copy = [...prev]
        copy[index] = { ...copy[index], ...next, error: undefined }
        return copy
      })
    },
    [clearHideTimer]
  )

  const updateDownload = React.useCallback(
    (id: string, patch: Partial<Omit<ShellDownload, "id">>) => {
      setDownloads((prev) =>
        prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
      )
    },
    []
  )

  const finishDownload = React.useCallback(
    (id: string) => {
      setDownloads((prev) =>
        prev.map((row) =>
          row.id === id
            ? { ...row, status: "done", progress: 1, error: undefined }
            : row
        )
      )
      clearHideTimer(id)
      const handle = window.setTimeout(() => {
        setDownloads((prev) => prev.filter((row) => row.id !== id))
        hideTimers.current.delete(id)
      }, DONE_HIDE_MS)
      hideTimers.current.set(id, handle)
    },
    [clearHideTimer]
  )

  const failDownload = React.useCallback(
    (id: string, error: string) => {
      clearHideTimer(id)
      setDownloads((prev) =>
        prev.map((row) =>
          row.id === id ? { ...row, status: "error", error } : row
        )
      )
    },
    [clearHideTimer]
  )

  const dismissDownload = React.useCallback(
    (id: string) => {
      clearHideTimer(id)
      setDownloads((prev) => prev.filter((row) => row.id !== id))
    },
    [clearHideTimer]
  )

  const setNowPlaying = React.useCallback((session: ShellNowPlaying | null) => {
    setNowPlayingState(session)
  }, [])

  const clearNowPlaying = React.useCallback((id?: string) => {
    setNowPlayingState((prev) => {
      if (!prev) return null
      if (id != null && prev.id !== id) return prev
      return null
    })
  }, [])

  const value = React.useMemo<ShellActivityContextValue>(
    () => ({
      downloads,
      nowPlaying,
      startDownload,
      updateDownload,
      finishDownload,
      failDownload,
      dismissDownload,
      setNowPlaying,
      clearNowPlaying,
    }),
    [
      downloads,
      nowPlaying,
      startDownload,
      updateDownload,
      finishDownload,
      failDownload,
      dismissDownload,
      setNowPlaying,
      clearNowPlaying,
    ]
  )

  return (
    <ShellActivityContext.Provider value={value}>
      {children}
    </ShellActivityContext.Provider>
  )
}

export function useShellActivity() {
  const ctx = React.useContext(ShellActivityContext)
  if (!ctx) {
    throw new Error(
      "useShellActivity must be used within ShellActivityProvider"
    )
  }
  return ctx
}

/** Optional: for call sites that may render outside the shell. */
export function useShellActivityOptional() {
  return React.useContext(ShellActivityContext)
}
