import { describe, expect, it } from "vitest"

import type { VoiceCard } from "@/db/voice-types"

import { groupJobsByVoiceId, voiceForChapterIndex } from "./kitchen-distribute"

function voice(id: string): VoiceCard {
  return {
    id,
    name: id,
    tags: [],
    modelId: "kokoro-82m",
    modelName: "Kokoro",
    engine: "kokoro",
    engineVoiceId: id,
    hasOriginalSample: false,
    hasProcessedSample: false,
    delivery: "local",
    freeTierNote: "Local · $0 after install (disk / GPU only)",
    tryUrl: null,
    visibility: "public",
    isCloned: false,
    isMine: false,
  }
}

describe("voiceForChapterIndex", () => {
  it("returns null when no voices", () => {
    expect(voiceForChapterIndex([], 0)).toBeNull()
  })

  it("round-robins across voices", () => {
    const voices = [voice("a"), voice("b"), voice("c")]
    expect(voiceForChapterIndex(voices, 0)?.id).toBe("a")
    expect(voiceForChapterIndex(voices, 1)?.id).toBe("b")
    expect(voiceForChapterIndex(voices, 2)?.id).toBe("c")
    expect(voiceForChapterIndex(voices, 3)?.id).toBe("a")
  })
})

describe("groupJobsByVoiceId", () => {
  it("groups preserving first-seen voice order", () => {
    const groups = groupJobsByVoiceId([
      { voiceId: "b", id: "1" },
      { voiceId: "a", id: "2" },
      { voiceId: "b", id: "3" },
    ])
    expect(groups.map((g) => g.voiceId)).toEqual(["b", "a"])
    expect(groups[0]?.jobs.map((j) => j.id)).toEqual(["1", "3"])
  })
})
