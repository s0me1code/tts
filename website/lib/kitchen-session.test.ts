import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  loadKitchenSession,
  saveKitchenSession,
} from "./kitchen-session"

function mockLocalStorage() {
  const store = new Map<string, string>()
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => store.clear(),
  }
  vi.stubGlobal("localStorage", localStorage)
  vi.stubGlobal("window", { localStorage })
  return store
}

describe("kitchen-session", () => {
  beforeEach(() => {
    mockLocalStorage()
  })

  it("returns empty defaults when nothing is stored", () => {
    expect(loadKitchenSession()).toEqual({
      selectedVoiceId: null,
      sourceMode: "paste",
      selectedPickId: null,
    })
  })

  it("round-trips voice, mode, and saved pick", () => {
    saveKitchenSession({
      selectedVoiceId: "voice-1",
      sourceMode: "source",
      selectedPickId: "pick-shadow",
    })
    expect(loadKitchenSession()).toEqual({
      selectedVoiceId: "voice-1",
      sourceMode: "source",
      selectedPickId: "pick-shadow",
    })
  })

  it("ignores invalid sourceMode", () => {
    localStorage.setItem(
      "tts.kitchen-session.v1",
      JSON.stringify({
        selectedVoiceId: "v",
        sourceMode: "nope",
        selectedPickId: "p",
      })
    )
    expect(loadKitchenSession().sourceMode).toBe("paste")
  })
})
