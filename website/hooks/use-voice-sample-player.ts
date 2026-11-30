"use client"

import * as React from "react"

import { useShellActivityOptional } from "@/components/shell-activity/shell-activity"
import type { VoiceSampleKind } from "@/db/voice-types"
import {
  installVoiceSample,
  isHelperVoiceSampleInstalled,
} from "@/lib/helper"
import {
  absoluteSiteSampleUrl,
  helperSampleUrl,
  siteSampleUrl,
} from "@/lib/voice-sample"

export type SamplePlayerKey = `${string}:${VoiceSampleKind}`

export function samplePlayerKey(
  voiceId: string,
  kind: VoiceSampleKind
): SamplePlayerKey {
  return `${voiceId}:${kind}`
}

function sampleDownloadId(key: SamplePlayerKey) {
  return `sample:${key}`
}

function sampleNowPlayingId(key: SamplePlayerKey) {
  return `sample-audio:${key}`
}

function sampleSubtitle(kind: string | undefined) {
  return kind === "original" ? "Original sample" : "Processed sample"
}

export function useVoiceSamplePlayer(helperConnected: boolean) {
  const shell = useShellActivityOptional()
  const audioRef = React.useRef<HTMLAudioElement | null>(null)
  const activeKeyRef = React.useRef<SamplePlayerKey | null>(null)
  const titleByVoiceIdRef = React.useRef<Map<string, string>>(new Map())
  const [activeKey, setActiveKey] = React.useState<SamplePlayerKey | null>(null)
  const [playing, setPlaying] = React.useState(false)
  const [installingKey, setInstallingKey] =
    React.useState<SamplePlayerKey | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const shellRef = React.useRef(shell)
  shellRef.current = shell
  activeKeyRef.current = activeKey

  const stop = React.useCallback(() => {
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.removeAttribute("src")
      audio.load()
    }
    const key = activeKeyRef.current
    setPlaying(false)
    setActiveKey(null)
    if (key) shellRef.current?.clearNowPlaying(sampleNowPlayingId(key))
  }, [])

  const playRef = React.useRef<
    (
      voiceId: string,
      kind: VoiceSampleKind,
      title?: string
    ) => Promise<void>
  >(async () => {})

  const publishNowPlaying = React.useCallback(
    (key: SamplePlayerKey, isPlaying: boolean) => {
      const activity = shellRef.current
      if (!activity) return
      const [voiceId, kind] = key.split(":")
      const title =
        (voiceId && titleByVoiceIdRef.current.get(voiceId)) ||
        voiceId ||
        key
      activity.setNowPlaying({
        id: sampleNowPlayingId(key),
        title,
        subtitle: sampleSubtitle(kind),
        playing: isPlaying,
        onTogglePlay: () => {
          if (isPlaying) {
            stop()
            return
          }
          void playRef.current(
            voiceId ?? "",
            (kind as VoiceSampleKind) || "processed",
            titleByVoiceIdRef.current.get(voiceId ?? "")
          )
        },
        onStop: stop,
      })
    },
    [stop]
  )

  React.useEffect(() => {
    const audio = new Audio()
    audioRef.current = audio
    const onEnded = () => {
      setPlaying(false)
      const key = activeKeyRef.current
      if (key) shellRef.current?.clearNowPlaying(sampleNowPlayingId(key))
    }
    audio.addEventListener("ended", onEnded)
    return () => {
      audio.pause()
      audio.removeEventListener("ended", onEnded)
      audioRef.current = null
      const key = activeKeyRef.current
      if (key) shellRef.current?.clearNowPlaying(sampleNowPlayingId(key))
    }
  }, [])

  const play = React.useCallback(
    async (voiceId: string, kind: VoiceSampleKind, title?: string) => {
      const audio = audioRef.current
      if (!audio) return
      const key = samplePlayerKey(voiceId, kind)
      const activity = shellRef.current
      if (title?.trim()) {
        titleByVoiceIdRef.current.set(voiceId, title.trim())
      }
      const displayTitle =
        titleByVoiceIdRef.current.get(voiceId) ?? title?.trim() ?? voiceId

      // Site stream first so audio.play() stays under the click gesture.
      try {
        audio.src = siteSampleUrl(voiceId, kind)
        audio.load()
        await audio.play()
        setActiveKey(key)
        setPlaying(true)
        setError(null)
        publishNowPlaying(key, true)
      } catch (err) {
        setPlaying(false)
        setActiveKey(key)
        setError(err instanceof Error ? err.message : "playback failed")
        activity?.clearNowPlaying(sampleNowPlayingId(key))
        return
      }

      if (!helperConnected) return

      // Only surface the download dock when bytes still need fetching.
      const alreadyCached = await isHelperVoiceSampleInstalled(voiceId, kind)
      const downloadId = sampleDownloadId(key)
      setInstallingKey(key)
      if (!alreadyCached) {
        activity?.startDownload(downloadId, "Voice sample", displayTitle)
      }
      const result = await installVoiceSample(
        voiceId,
        kind,
        absoluteSiteSampleUrl(voiceId, kind)
      )
      setInstallingKey(null)
      if (!result.ok) {
        if (!alreadyCached) {
          activity?.failDownload(downloadId, result.error)
        }
        return
      }
      if (!alreadyCached) {
        if (result.cached) {
          activity?.dismissDownload(downloadId)
        } else {
          activity?.finishDownload(downloadId)
        }
      }
      if (audioRef.current !== audio) return

      // If still on this sample and paused/ended, switch src to local for next play.
      // Do not interrupt active site-stream playback mid-clip.
      if (!audio.paused && !audio.ended) return
      audio.src = helperSampleUrl(voiceId, kind)
    },
    [helperConnected, publishNowPlaying]
  )
  playRef.current = play

  const toggle = React.useCallback(
    async (voiceId: string, kind: VoiceSampleKind, title?: string) => {
      const key = samplePlayerKey(voiceId, kind)
      if (playing && activeKey === key) {
        stop()
        return
      }
      await play(voiceId, kind, title)
    },
    [activeKey, play, playing, stop]
  )

  return React.useMemo(
    () => ({
      activeKey,
      playing,
      installingKey,
      error,
      play,
      toggle,
      stop,
    }),
    [activeKey, playing, installingKey, error, play, toggle, stop]
  )
}
