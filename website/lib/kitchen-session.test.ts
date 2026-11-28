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
      selectedVoiceIds: [],
      secondaryVoiceId: null,
      selectedCollectionId: null,
      secondaryCollectionId: null,
      sourceMode: "paste",
      selectedPickId: null,
      selectedPlaylistId: null,
      dualLanguage: false,
      mixVoices: false,
      secondarySourceMode: "source",
      primaryLanguageCode: null,
      secondaryLanguageCode: null,
      useGoogleTranslate: true,
      chapterFrom: null,
      chapterTo: null,
    })
  })

  it("round-trips language layer under one pick", () => {
    saveKitchenSession({
      selectedVoiceIds: ["voice-1"],
      secondaryVoiceId: "voice-zh",
      selectedCollectionId: "col-fav",
      secondaryCollectionId: "col-zh",
      sourceMode: "source",
      selectedPickId: "pick-shadow",
      selectedPlaylistId: "pl-morning",
      dualLanguage: true,
      mixVoices: false,
      secondarySourceMode: "source",
      primaryLanguageCode: "en",
      secondaryLanguageCode: "zh",
      useGoogleTranslate: false,
      chapterFrom: 12,
      chapterTo: 18,
    })
    expect(loadKitchenSession()).toEqual({
      selectedVoiceIds: ["voice-1"],
      secondaryVoiceId: "voice-zh",
      selectedCollectionId: "col-fav",
      secondaryCollectionId: "col-zh",
      sourceMode: "source",
      selectedPickId: "pick-shadow",
      selectedPlaylistId: "pl-morning",
      dualLanguage: true,
      mixVoices: false,
      secondarySourceMode: "source",
      primaryLanguageCode: "en",
      secondaryLanguageCode: "zh",
      useGoogleTranslate: false,
      chapterFrom: 12,
      chapterTo: 18,
    })
  })

  it("leaves chapter range null for older sessions", () => {
    localStorage.setItem(
      "tts.kitchen-session.v1",
      JSON.stringify({
        selectedVoiceIds: ["v"],
        selectedPickId: "p",
      })
    )
    const session = loadKitchenSession()
    expect(session.chapterFrom).toBeNull()
    expect(session.chapterTo).toBeNull()
  })

  it("infers mixVoices from multi-select when key is missing", () => {
    localStorage.setItem(
      "tts.kitchen-session.v1",
      JSON.stringify({
        selectedVoiceIds: ["a", "b"],
        dualLanguage: false,
      })
    )
    expect(loadKitchenSession().mixVoices).toBe(true)
  })

  it("defaults missing useGoogleTranslate to true", () => {
    localStorage.setItem(
      "tts.kitchen-session.v1",
      JSON.stringify({
        selectedVoiceIds: ["v"],
        dualLanguage: true,
        secondaryLanguageCode: "de",
      })
    )
    expect(loadKitchenSession().useGoogleTranslate).toBe(true)
  })

  it("migrates legacy selectedVoiceId to selectedVoiceIds", () => {
    localStorage.setItem(
      "tts.kitchen-session.v1",
      JSON.stringify({
        selectedVoiceId: "legacy-voice",
        sourceMode: "paste",
      })
    )
    expect(loadKitchenSession().selectedVoiceIds).toEqual(["legacy-voice"])
  })

  it("ignores invalid sourceMode", () => {
    localStorage.setItem(
      "tts.kitchen-session.v1",
      JSON.stringify({
        selectedVoiceIds: ["v"],
        sourceMode: "nope",
        selectedPickId: "p",
      })
    )
    expect(loadKitchenSession().sourceMode).toBe("paste")
  })
})
