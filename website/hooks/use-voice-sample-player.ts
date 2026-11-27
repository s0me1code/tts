"use client"

import * as React from "react"

import type { VoiceSampleKind } from "@/db/voice-types"
import { installVoiceSample } from "@/lib/helper"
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

export function useVoiceSamplePlayer(helperConnected: boolean) {
  const audioRef = React.useRef<HTMLAudioElement | null>(null)
  const [activeKey, setActiveKey] = React.useState<SamplePlayerKey | null>(null)
  const [playing, setPlaying] = React.useState(false)
  const [installingKey, setInstallingKey] =
    React.useState<SamplePlayerKey | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    const audio = new Audio()
    audioRef.current = audio
    const onEnded = () => setPlaying(false)
    audio.addEventListener("ended", onEnded)
    return () => {
      audio.pause()
      audio.removeEventListener("ended", onEnded)
      audioRef.current = null
    }
  }, [])

  const stop = React.useCallback(() => {
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.removeAttribute("src")
      audio.load()
    }
    setPlaying(false)
    setActiveKey(null)
  }, [])

  const play = React.useCallback(
    async (voiceId: string, kind: VoiceSampleKind) => {
      const audio = audioRef.current
      if (!audio) return
      const key = samplePlayerKey(voiceId, kind)

      // Site stream first so audio.play() stays under the click gesture.
      try {
        audio.src = siteSampleUrl(voiceId, kind)
        audio.load()
        await audio.play()
        setActiveKey(key)
        setPlaying(true)
        setError(null)
      } catch (err) {
        setPlaying(false)
        setActiveKey(key)
        setError(err instanceof Error ? err.message : "playback failed")
        return
      }

      if (!helperConnected) return

      setInstallingKey(key)
      const result = await installVoiceSample(
        voiceId,
        kind,
        absoluteSiteSampleUrl(voiceId, kind)
      )
      setInstallingKey(null)
      if (!result.ok || audioRef.current !== audio) return

      // If still on this sample and paused/ended, switch src to local for next play.
      // Do not interrupt active site-stream playback mid-clip.
      if (!audio.paused && !audio.ended) return
      audio.src = helperSampleUrl(voiceId, kind)
    },
    [helperConnected]
  )

  const toggle = React.useCallback(
    async (voiceId: string, kind: VoiceSampleKind) => {
      const key = samplePlayerKey(voiceId, kind)
      if (playing && activeKey === key) {
        stop()
        return
      }
      await play(voiceId, kind)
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
