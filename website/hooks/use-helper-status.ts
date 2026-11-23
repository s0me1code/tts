"use client"

import { useEffect, useState } from "react"

import {
  EXPECTED_HELPER_VERSION,
  acceptDevChannel,
  classifyHealth,
  fetchHelperHealth,
  type HelperConnectionState,
  type HelperHealth,
} from "@/lib/helper"

const POLL_MS = 5_000

export type HelperStatusSnapshot = {
  state: HelperConnectionState
  health: HelperHealth | null
  expectedVersion: string
}

/** Polls local helper /health and classifies prod install / update state. */
export function useHelperStatus(): HelperStatusSnapshot {
  const [state, setState] = useState<HelperConnectionState>("checking")
  const [health, setHealth] = useState<HelperHealth | null>(null)

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const acceptDev = acceptDevChannel()

    async function poll() {
      const next = await fetchHelperHealth(undefined, controller.signal)
      if (cancelled) return
      setHealth(next)
      setState(
        classifyHealth(next, {
          expectedVersion: EXPECTED_HELPER_VERSION,
          acceptDev,
        })
      )
    }

    void poll()
    const id = window.setInterval(() => void poll(), POLL_MS)

    return () => {
      cancelled = true
      controller.abort()
      window.clearInterval(id)
    }
  }, [])

  return {
    state,
    health,
    expectedVersion: EXPECTED_HELPER_VERSION,
  }
}
